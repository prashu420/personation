import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userRole = session.user.role;
    const userId = session.user.id;

    let teamMembers = [];

    if (userRole === 'admin') {
      // Admin (Regional Head): Get all teammates in their region
      const adminInfo = await query(
        'SELECT region_id FROM users WHERE user_id = $1',
        [userId]
      );

      if (adminInfo.rows.length === 0) {
        return NextResponse.json({ error: "Admin info not found" }, { status: 404 });
      }

      const regionId = adminInfo.rows[0].region_id;

      if (regionId) {
        const result = await query(`
          SELECT
            u.user_id,
            u.username,
            u.email,
            u.role,
            u.is_active,
            d.department_name,
            r.region_name
          FROM users u
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          WHERE u.region_id = $1
            AND u.role IN ('salesperson', 'sub_admin', 'admin')
            AND u.user_id != $2
            AND u.is_active = true
          ORDER BY u.username ASC
        `, [regionId, userId]);

        teamMembers = result.rows;
      }
    } else if (userRole === 'sub_admin') {
      // Sub-admin (Manager): Get all teammates in their department AND region
      const subAdminInfo = await query(
        'SELECT department_id, region_id FROM users WHERE user_id = $1',
        [userId]
      );

      if (subAdminInfo.rows.length === 0) {
        return NextResponse.json({ error: "Sub-admin info not found" }, { status: 404 });
      }

      const { department_id, region_id } = subAdminInfo.rows[0];

      if (department_id && region_id) {
        const result = await query(`
          SELECT 
            u.user_id,
            u.username,
            u.email,
            u.role,
            u.is_active,
            d.department_name,
            r.region_name
          FROM users u
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          WHERE u.department_id = $1 
            AND u.region_id = $2
            AND u.role IN ('salesperson', 'admin')
            AND u.is_active = true
          ORDER BY u.username ASC
        `, [department_id, region_id]);

        teamMembers = result.rows;
      }
    } else {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    return NextResponse.json(teamMembers);
  } catch (error) {
    console.error('Error fetching team members:', error);
    return NextResponse.json(
      { error: "Failed to fetch team members" },
      { status: 500 }
    );
  }
}
