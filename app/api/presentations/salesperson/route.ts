import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.user.role !== "salesperson") {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    // Fetch presentations for this salesperson using new schema
    const result = await query(
      `SELECT 
        p.presentation_id as id,
        p.presentation_id,
        p.source_file_name,
        p.source_file_path,
        p.source_upload_date,
        p.delivered_file_name,
        p.delivered_file_path,
        p.delivered_upload_date,
        p.expected_delivery_date,
        p.timezone,
        p.end_client,
        p.voice_note_path,
        p.status,
        p.notes,
        source_u.user_id as source_user_id,
        source_u.username as source_username,
        delivered_u.user_id as delivered_user_id,
        delivered_u.username as delivered_username,
        u.username,
        u.email,
        u.role,
        d.department_name,
        r.region_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      JOIN users source_u ON p.source_uploaded_by = source_u.user_id
      LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE p.salesperson_id = $1
      ORDER BY p.source_upload_date DESC`,
      [session.user.id] // Using session.user.id which is set correctly in auth-options.ts
    );

    // Debug: Log the raw database query results
    console.log('Raw Database Query Results:', JSON.stringify(result.rows, null, 2));
    console.log('First row notes field:', result.rows[0]?.notes);

    // Fetch all comments for these presentations
    const ids = result.rows.map(row => row.id);
    let commentsMap: Record<number, any[]> = {};
    if (ids.length > 0) {
      const commentsResult = await query(
        `SELECT pc.comment_id, pc.presentation_id, pc.user_id, u.username, pc.comment_text, pc.created_at
         FROM presentation_comments pc
         JOIN users u ON pc.user_id = u.user_id
         WHERE pc.presentation_id = ANY($1::int[]) ORDER BY pc.created_at ASC`,
        [ids]
      );
      commentsMap = commentsResult.rows.reduce((acc, c) => {
        if (!acc[c.presentation_id]) acc[c.presentation_id] = [];
        acc[c.presentation_id].push(c);
        return acc;
      }, {} as Record<number, any[]>);
    }

    // Attach comments to each presentation
    const presentations = result.rows.map(row => {
      console.log(`Processing row with ID ${row.id}, notes:`, row.notes);
      return {
      id: row.id,
      presentation_id: row.id,
      // Map new schema fields to response
      source_file_name: row.source_file_name,
      source_file_path: row.source_file_path,
      source_upload_date: row.source_upload_date,
      delivered_file_name: row.delivered_file_name,
      delivered_file_path: row.delivered_file_path,
      delivered_upload_date: row.delivered_upload_date,
      // Add uploader information
      source_uploader: {
        user_id: row.source_user_id,
        username: row.source_username
      },
      delivered_by: row.delivered_user_id ? {
        user_id: row.delivered_user_id,
        username: row.delivered_username
      } : null,
      // For backward compatibility
      file_name: row.source_file_name,
      file_path: row.source_file_path,
      upload_date: row.source_upload_date,
      expected_delivery_date: row.expected_delivery_date,
      timezone: row.timezone,
      end_client: row.end_client,
      voice_note_path: row.voice_note_path,
      status: row.status,
      notes: row.notes,
      salesperson: {
        username: row.username,
        email: row.email,
        department: row.department_name
      },
      comments: commentsMap[row.id] || []
    };
    });

    return NextResponse.json(presentations);
  } catch (error) {
    console.error("Error fetching salesperson presentations:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}