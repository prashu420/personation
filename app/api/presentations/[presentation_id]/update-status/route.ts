import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(
  request: Request,
  { params }: { params: { presentation_id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Unauthorized - Only super admin can update status" },
        { status: 401 }
      );
    }

    const { status } = await request.json();
    if (!status || !["work_in_progress", "completed"].includes(status)) {
      return NextResponse.json(
        { error: "Invalid status. Must be 'work_in_progress' or 'completed'" },
        { status: 400 }
      );
    }

    const presentationId = params.presentation_id;
    const result = await query(
      `UPDATE presentations 
       SET status = $1
       WHERE presentation_id = $2 
       RETURNING *`,
      [status, presentationId]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { error: "Presentation not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error updating presentation status:", error);
    return NextResponse.json(
      { error: "Failed to update presentation status" },
      { status: 500 }
    );
  }
}