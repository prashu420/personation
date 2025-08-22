import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const roles = url.searchParams.get("roles")?.split(",") || [];
    const salespersonId = url.searchParams.get("salesperson_id");

    if (roles.length === 0) {
      return NextResponse.json({ error: "Roles parameter is required" }, { status: 400 });
    }

    const response: any = {};

    // Get admins if requested
    if (roles.includes("admin")) {
      const adminsResult = await query(`
        SELECT
          u.user_id,
          u.username,
          u.email,
          u.role,
          u.department_id,
          u.region_id
        FROM users u
        WHERE u.role = 'admin'
        ORDER BY u.user_id
      `);
      response.admins = adminsResult.rows;
    }

    // Get sub_admins if requested
    if (roles.includes("sub_admin")) {
      const subAdminsResult = await query(`
        SELECT
          u.user_id,
          u.username,
          u.email,
          u.role,
          u.department_id,
          u.region_id
        FROM users u
        WHERE u.role = 'sub_admin'
        ORDER BY u.user_id
      `);
      response.subAdmins = subAdminsResult.rows;
    }

    // Get salesperson if ID is provided
    if (salespersonId) {
      const salespersonResult = await query(`
        SELECT 
          u.user_id,
          u.username,
          u.email,
          u.role,
          u.department_id,
          u.region_id
        FROM users u
        WHERE u.user_id = $1 AND u.role = 'salesperson'
      `, [salespersonId]);

      if (salespersonResult.rows.length > 0) {
        response.salesperson = salespersonResult.rows[0];
      }
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching users by role:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}
