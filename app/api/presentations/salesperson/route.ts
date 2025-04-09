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

    console.log("Fetching presentations for salesperson:", session.user.user_id);

    const result = await query(
      `SELECT 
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
        u.role,
        d.department_name,
        r.region_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE p.salesperson_id = $1
      ORDER BY p.upload_date DESC`,
      [session.user.user_id]
    );

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching salesperson presentations:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
} 