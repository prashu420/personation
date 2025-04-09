import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const result = await query(
      `
      SELECT 
        r.region_id as id,
        r.region_name as name,
        r.department_id,
        d.department_name
      FROM regions r
      JOIN departments d ON r.department_id = d.department_id
      ORDER BY d.department_name, r.region_name
      `,
      []
    );

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching regions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch regions' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { region_name, department_id } = await req.json();

    if (!region_name || !department_id) {
      return NextResponse.json(
        { error: "Region name and department ID are required" },
        { status: 400 }
      );
    }

    const result = await query(
      "INSERT INTO regions (region_name, department_id) VALUES ($1, $2) RETURNING *",
      [region_name, department_id]
    );

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error creating region:", error);
    return NextResponse.json(
      { error: "Failed to create region" },
      { status: 500 }
    );
  }
} 