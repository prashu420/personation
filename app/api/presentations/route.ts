import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Pool } from "pg";
import { join } from "path";
import { writeFile, mkdir } from "fs/promises";
import { query } from "@/lib/db";
import { NextRequest } from "next/server";

type FileType = 'original' | 'revised' | 'voice_note';

const getFilePath = async (type: FileType, filename: string): Promise<string> => {
  const publicDir = join(process.cwd(), 'public');
  let directory: string;

  switch (type) {
    case 'original':
      directory = join(publicDir, 'uploads', 'original');
      break;
    case 'revised':
      directory = join(publicDir, 'uploads', 'revised');
      break;
    case 'voice_note':
      directory = join(publicDir, 'voice_notes');
      break;
    default:
      throw new Error('Invalid file type');
  }

  // Ensure directory exists
  await mkdir(directory, { recursive: true });
  return join(directory, filename);
};

// Create a new pool instance
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const salespersonId = url.searchParams.get('salespersonId');

    let sql = ``;

    // Add role-based filtering
    switch (session.user.role) {
      case "salesperson":
        sql = `
          SELECT 
            p.presentation_id,
            p.file_name,
            p.file_path,
            p.expected_delivery_date,
            p.voice_note_path,
            p.upload_date,
            p.type,
            p.original_presentation_id,
            p.salesperson_id,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          WHERE p.salesperson_id = $1
          ORDER BY 
            CASE 
              WHEN p.type = 'original' THEN p.expected_delivery_date
              ELSE p.upload_date
            END DESC
        `;
        break;
      case "sub_admin":
        sql = `
          SELECT 
            p.presentation_id,
            p.file_name,
            p.file_path,
            p.expected_delivery_date,
            p.voice_note_path,
            p.upload_date,
            p.type,
            p.original_presentation_id,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          JOIN departments d ON u.department_id = d.department_id
          JOIN regions r ON u.region_id = r.region_id
          WHERE u.department_id = $1 
          AND u.region_id = $2
          AND u.role = 'salesperson'
          AND u.is_active = true
          ${salespersonId ? 'AND p.salesperson_id = $3' : ''}
          ORDER BY 
            CASE 
              WHEN p.type = 'original' THEN p.expected_delivery_date
              ELSE p.upload_date
            END DESC
        `;
        break;
      case "admin":
        sql = `
          SELECT 
            p.presentation_id,
            p.file_name,
            p.file_path,
            p.expected_delivery_date,
            p.voice_note_path,
            p.upload_date,
            p.type,
            p.original_presentation_id,
            p.salesperson_id,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          WHERE u.department_id = $1
          ORDER BY 
            u.username ASC,
            CASE 
              WHEN p.type = 'original' THEN p.expected_delivery_date
              ELSE p.upload_date
            END DESC
        `;
        break;
      default: // super_admin
        sql = `
          SELECT 
            p.presentation_id,
            p.file_name,
            p.file_path,
            p.expected_delivery_date,
            p.voice_note_path,
            p.upload_date,
            p.type,
            p.original_presentation_id,
            p.salesperson_id,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          ORDER BY 
            u.username ASC,
            CASE 
              WHEN p.type = 'original' THEN p.expected_delivery_date
              ELSE p.upload_date
            END DESC
        `;
    }

    const params = [];
    if (session.user.role === "salesperson") {
      params.push(session.user.id);
    } else if (session.user.role === "sub_admin") {
      if (!session.user.department_id || !session.user.region_id) {
        return NextResponse.json(
          { error: "Sub-admin must be assigned to both a department and region" },
          { status: 400 }
        );
      }
      params.push(session.user.department_id, session.user.region_id);
      if (salespersonId) {
        params.push(parseInt(salespersonId));
      }
    } else if (session.user.role === "admin") {
      if (!session.user.department_id) {
        return NextResponse.json(
          { error: "Admin must be assigned to a department" },
          { status: 400 }
        );
      }
      params.push(session.user.department_id);
    }

    console.log("Executing query with role:", session.user.role);
    console.log("Query params:", params);

    const result = await query(sql, params);
    
    console.log("Found presentations:", result.rows.length);
    
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Failed to fetch presentations" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const voiceNote = formData.get('voiceNote') as File;
    const clientId = formData.get('clientId') as string;

    if (!file || !clientId) {
      return NextResponse.json(
        { error: 'File and client ID are required' },
        { status: 400 }
      );
    }

    // Save the presentation file
    const presentationPath = await getFilePath('original', file.name);
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    await writeFile(presentationPath, fileBuffer);

    // Save the voice note if provided
    let voiceNotePath = null;
    if (voiceNote) {
      voiceNotePath = await getFilePath('voice_note', voiceNote.name);
      const voiceNoteBuffer = Buffer.from(await voiceNote.arrayBuffer());
      await writeFile(voiceNotePath, voiceNoteBuffer);
    }

    // Insert the presentation record into the database
    const result = await query(
      `INSERT INTO presentations (
        salesperson_id,
        client_id,
        file_name,
        voice_note,
        status,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING *`,
      [
        session.user.id,
        clientId,
        file.name,
        voiceNote ? voiceNote.name : null,
        'pending',
      ]
    );

    return NextResponse.json({
      message: 'Presentation uploaded successfully',
      presentation: result.rows[0]
    });

  } catch (error) {
    console.error('Error uploading presentation:', error);
    return NextResponse.json(
      { error: 'Failed to upload presentation' },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const {
      presentation_id,
      revised_file_path,
      status,
      feedback,
    } = await req.json();

    if (!presentation_id) {
      return NextResponse.json(
        { error: "Presentation ID is required" },
        { status: 400 }
      );
    }

    // Check if user has permission to update this presentation
    const client = await pool.connect();
    try {
      const checkResult = await client.query(
        `SELECT p.*, u.department_id, u.region_id
         FROM presentations p
         JOIN users u ON p.salesperson_id = u.user_id
         WHERE p.presentation_id = $1`,
        [presentation_id]
      );

      if (checkResult.rows.length === 0) {
        return NextResponse.json(
          { error: "Presentation not found" },
          { status: 404 }
        );
      }

      const presentation = checkResult.rows[0];

      // Check permissions based on role
      if (session.user.role === "salesperson" && presentation.salesperson_id !== session.user.id) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      } else if (session.user.role === "sub_admin" && presentation.region_id !== session.user.region_id) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      } else if (session.user.role === "admin" && presentation.department_id !== session.user.department_id) {
        return NextResponse.json(
          { error: "Unauthorized" },
          { status: 401 }
        );
      }

      const result = await client.query(
        `UPDATE presentations 
         SET revised_file_path = $1, status = $2, feedback = $3
         WHERE presentation_id = $4 RETURNING *`,
        [revised_file_path, status, feedback, presentation_id]
      );

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error updating presentation:", error);
    return NextResponse.json(
      { error: "Failed to update presentation" },
      { status: 500 }
    );
  }
} 