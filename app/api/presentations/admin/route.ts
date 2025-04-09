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

    if (session.user.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const result = await query(
      `SELECT 
        p.presentation_id as id,
        p.file_name,
        p.file_path,
        p.expected_delivery_date,
        p.voice_note_path,
        p.upload_date,
        p.type,
        u.user_id as salesperson_id,
        u.username,
        u.email,
        d.department_name,
        r.region_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE u.is_active = true
      ORDER BY p.expected_delivery_date ASC`,
      []
    );

    // Transform the data to include salesperson info in the expected format
    const presentations = result.rows.map(row => ({
      id: row.id,
      file_name: row.file_name,
      file_path: row.file_path,
      expected_delivery_date: row.expected_delivery_date,
      voice_note_path: row.voice_note_path,
      upload_date: row.upload_date,
      type: row.type,
      salesperson_id: row.salesperson_id,
      salesperson: {
        username: row.username,
        email: row.email,
        department: row.department_name
      }
    }));

    return NextResponse.json(presentations);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
} 