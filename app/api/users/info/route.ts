import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Get user_id from session
    const userId = session.user.user_id;
    
    if (!userId) {
      return NextResponse.json(
        { error: "User ID not found in session" },
        { status: 400 }
      );
    }

    const result = await query(
      `SELECT 
        r.region_name,
        d.department_name
      FROM users u
      LEFT JOIN regions r ON u.region_id = r.region_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      WHERE u.user_id = $1 AND u.is_active = true`,
      [userId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "User information not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error fetching user info:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
} 