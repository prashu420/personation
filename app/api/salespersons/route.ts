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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "sub_admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!session.user.department_id || !session.user.region_id) {
      return NextResponse.json(
        { error: "Sub-admin must be assigned to both a department and region" },
        { status: 400 }
      );
    }

    const sql = `
      SELECT 
        u.user_id,
        u.username,
        u.email,
        d.department_name,
        r.region_name,
        (
          SELECT COUNT(*) 
          FROM presentations p 
          WHERE p.salesperson_id = u.user_id AND p.type = 'original'
        ) as source_count,
        (
          SELECT COUNT(*) 
          FROM presentations p 
          WHERE p.salesperson_id = u.user_id AND p.type = 'revised'
        ) as delivered_count
      FROM users u
      JOIN departments d ON u.department_id = d.department_id
      JOIN regions r ON u.region_id = r.region_id
      WHERE u.department_id = $1 
      AND u.region_id = $2
      AND u.role = 'salesperson'
      AND u.is_active = true
      ORDER BY u.username ASC
    `;

    const result = await query(sql, [session.user.department_id, session.user.region_id]);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching salespersons:", error);
    return NextResponse.json(
      { error: "Failed to fetch salespersons" },
      { status: 500 }
    );
  }
} 