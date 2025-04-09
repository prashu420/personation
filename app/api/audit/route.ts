import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const user_id = searchParams.get("user_id");
    const action_type = searchParams.get("action_type");
    const start_date = searchParams.get("start_date");
    const end_date = searchParams.get("end_date");

    let queryString = `
      SELECT a.*, u.username
      FROM audit_log a
      JOIN users u ON a.user_id = u.user_id
    `;

    const queryParams = [];
    let paramCount = 1;

    if (user_id) {
      queryString += ` WHERE a.user_id = $${paramCount}`;
      queryParams.push(user_id);
      paramCount++;
    }
    if (action_type) {
      queryString += ` ${paramCount === 1 ? "WHERE" : "AND"} a.action_type = $${paramCount}`;
      queryParams.push(action_type);
      paramCount++;
    }
    if (start_date) {
      queryString += ` ${paramCount === 1 ? "WHERE" : "AND"} a.action_date >= $${paramCount}`;
      queryParams.push(start_date);
      paramCount++;
    }
    if (end_date) {
      queryString += ` ${paramCount === 1 ? "WHERE" : "AND"} a.action_date <= $${paramCount}`;
      queryParams.push(end_date);
      paramCount++;
    }

    queryString += " ORDER BY a.action_date DESC";

    const result = await query(queryString, queryParams);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Error fetching audit log:", error);
    return NextResponse.json(
      { error: "Failed to fetch audit log" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { action_type, action_details } = await req.json();

    if (!action_type || !action_details) {
      return NextResponse.json(
        { error: "Required fields are missing" },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO audit_log (
        user_id, action_type, action_details
      ) VALUES ($1, $2, $3) RETURNING *`,
      [session.user.id, action_type, action_details]
    );

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error creating audit log entry:", error);
    return NextResponse.json(
      { error: "Failed to create audit log entry" },
      { status: 500 }
    );
  }
} 