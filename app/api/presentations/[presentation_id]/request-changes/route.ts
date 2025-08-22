import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request, { params }: { params: { presentation_id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const presentationId = params.presentation_id;
    const { comment } = await request.json();

    // Fetch current presentation and status
    const presResult = await query(
      "SELECT * FROM presentations WHERE presentation_id = $1",
      [presentationId]
    );
    if (presResult.rows.length === 0) {
      return NextResponse.json({ error: "Presentation not found" }, { status: 404 });
    }
    const presentation = presResult.rows[0];
    
    // Check if there's a delivered file or if it's delivered via email
    const hasDeliveredFile = presentation.delivered_file_path !== null;
    const isDeliveredViaEmail = presentation.status === 'delivered_via_email';

    // Request changes logic based on role and status
    let allowed = false;
    if (
      session.user.role === "salesperson" &&
      presentation.salesperson_id === session.user.user_id &&
      (hasDeliveredFile || isDeliveredViaEmail ? (presentation.status === "delivered" || presentation.status === "delivered_via_email") : true)
    ) {
      allowed = true;
    } else if (
      (session.user.role === "sub_admin" || session.user.role === "admin") &&
      (presentation.status === "pending" || presentation.status === "delivered" || presentation.status === "delivered_via_email")
    ) {
      allowed = true;
    }

    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Only update status if there's a delivered file OR delivered_via_email AND a valid comment is provided
    if ((hasDeliveredFile || isDeliveredViaEmail) && comment && comment.trim()) {
      // Update status
      await query(
        "UPDATE presentations SET status = $1 WHERE presentation_id = $2",
        ["changes_requested", presentationId]
      );

      // Log in approval_history
      await query(
        `INSERT INTO approval_history (presentation_id, approved_by, approval_status, notes, file_type) VALUES ($1, $2, $3, $4, $5)`,
        [presentationId, session.user.user_id, "changes_requested", comment, "delivered"]
      );

      // Log in audit_log with file_type
      await query(
        `INSERT INTO audit_log (user_id, action, presentation_id, file_type) VALUES ($1, $2, $3, $4)`,
        [session.user.user_id, "changes_requested", presentationId, "delivered"]
      );
      
      console.log("[request-changes] Updated status to 'changes_requested'", {
        presentation_id: presentationId,
        hasDeliveredFile: true,
        commentProvided: true
      });
    } else {
      console.log("[request-changes] Comment added without status change", {
        presentation_id: presentationId,
        hasDeliveredFile: false
      });
    }

    // Add comment if provided
    if (comment) {
      await query(
        `INSERT INTO presentation_comments (presentation_id, user_id, comment_text, file_type) VALUES ($1, $2, $3, $4)`,
        [presentationId, session.user.user_id, comment, "delivered"]
      );

      // Send email notification for the change request asynchronously (don't wait for it)
      setImmediate(async () => {
        try {
          const { notifyChangesRequested } = await import('@/lib/email');
          await notifyChangesRequested(
            parseInt(presentationId),
            comment,
            session.user.user_id
          );
        } catch (emailError) {
          console.error('Error sending change request email notification:', emailError);
          // Email failure doesn't affect the request
        }
      });
    }

    return NextResponse.json({ success: true, status: "changes_requested" });
  } catch (error) {
    console.error("Error requesting changes:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
