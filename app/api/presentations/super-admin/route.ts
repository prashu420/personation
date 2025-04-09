import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const sql = `
      SELECT 
        p.presentation_id as id,
        p.file_name,
        p.file_path,
        p.expected_delivery_date,
        p.voice_note_path,
        p.upload_date,
        p.type,
        u.username as "salesperson.username",
        u.email as "salesperson.email",
        d.department_name as "salesperson.department"
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      WHERE u.is_active = true
      ORDER BY 
        CASE 
          WHEN p.type = 'original' THEN p.expected_delivery_date 
          ELSE p.upload_date 
        END DESC
    `;

    const result = await query(sql);

    // Transform the flat result into nested objects
    const presentations = result.rows.map(row => ({
      id: row.id,
      file_name: row.file_name,
      file_path: row.file_path,
      expected_delivery_date: row.expected_delivery_date,
      voice_note_path: row.voice_note_path,
      upload_date: row.upload_date,
      type: row.type,
      salesperson: {
        username: row["salesperson.username"],
        email: row["salesperson.email"],
        department: row["salesperson.department"]
      }
    }));

    return NextResponse.json(presentations);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Failed to fetch presentations" },
      { status: 500 }
    );
  }
} 