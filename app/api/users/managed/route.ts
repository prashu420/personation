import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only admin and sub-admin can access this endpoint
    if (session.user.role !== 'admin' && session.user.role !== 'sub_admin' && session.user.role !== 'super_admin') {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Get user details from database
    const userResult = await query(
      "SELECT user_id, department_id, region_id FROM users WHERE email = $1",
      [session.user.email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const currentUser = userResult.rows[0];
    let queryResult;

    // For admin, get salespersons in their department
    if (session.user.role === 'admin') {
      queryResult = await query(
        `SELECT u.user_id, u.username, u.email, d.department_name, r.region_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.department_id
         LEFT JOIN regions r ON u.region_id = r.region_id
         WHERE u.role = 'salesperson'
         AND u.is_active = true
         AND u.department_id = $1
         ORDER BY u.username ASC`,
        [currentUser.department_id]
      );
    }
    
    // For sub-admin, get salespersons in their region
    else if (session.user.role === 'sub_admin') {
      queryResult = await query(
        `SELECT u.user_id, u.username, u.email, d.department_name, r.region_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.department_id
         LEFT JOIN regions r ON u.region_id = r.region_id
         WHERE u.role = 'salesperson'
         AND u.is_active = true
         AND u.region_id = $1
         ORDER BY u.username ASC`,
        [currentUser.region_id]
      );
    }
    
    // For super-admin, get all salespersons
    else if (session.user.role === 'super_admin') {
      queryResult = await query(
        `SELECT u.user_id, u.username, u.email, d.department_name, r.region_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.department_id
         LEFT JOIN regions r ON u.region_id = r.region_id
         WHERE u.role = 'salesperson'
         AND u.is_active = true
         ORDER BY u.username ASC`
      );
    } else {
      queryResult = { rows: [] };
    }

    return NextResponse.json({ users: queryResult.rows });
  } catch (error) {
    console.error("Error fetching managed users:", error);
    return NextResponse.json(
      { error: "Failed to fetch managed users" },
      { status: 500 }
    );
  }
}
