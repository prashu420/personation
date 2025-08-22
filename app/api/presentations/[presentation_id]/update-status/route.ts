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

    // Allow super admin to set any valid status
    const validStatuses = [
      'pending',
      'pending_admin_approval',
      'admin_approved',
      'work_in_progress',
      'completed',
      'revised',
      'changes_requested',
      'approved',
      'delivered',
      'delivered_via_email'
    ];

    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
        { status: 400 }
      );
    }

    const presentationId = params.presentation_id;

    // Get current status before updating
    const currentResult = await query(
      `SELECT status FROM presentations WHERE presentation_id = $1`,
      [presentationId]
    );

    if (currentResult.rowCount === 0) {
      return NextResponse.json(
        { error: "Presentation not found" },
        { status: 404 }
      );
    }

    const oldStatus = currentResult.rows[0].status;

    // Update the status
    const result = await query(
      `UPDATE presentations
       SET status = $1
       WHERE presentation_id = $2
       RETURNING *`,
      [status, presentationId]
    );

    // Send email notification asynchronously (don't wait for it)
    setImmediate(async () => {
      try {
        const { notifyStatusChanged } = await import('@/lib/email');
        await notifyStatusChanged(
          parseInt(presentationId),
          oldStatus,
          status,
          session.user.user_id
        );
      } catch (emailError) {
        console.error('Error sending status change email notification:', emailError);
        // Email failure doesn't affect the status update
      }
    });

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error updating presentation status:", error);
    return NextResponse.json(
      { error: "Failed to update presentation status" },
      { status: 500 }
    );
  }
}