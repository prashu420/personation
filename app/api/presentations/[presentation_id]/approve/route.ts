import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export async function POST(request: Request, { params }: { params: { presentation_id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const presentationId = params.presentation_id;

    // Fetch current presentation and status
    const presResult = await query(
      "SELECT * FROM presentations WHERE presentation_id = $1",
      [presentationId]
    );
    if (presResult.rows.length === 0) {
      return NextResponse.json({ error: "Presentation not found" }, { status: 404 });
    }
    const presentation = presResult.rows[0];

    // Approval logic based on role and status
    let allowed = false;
    let newStatus = presentation.status; // Default to current status
    console.log("Current Presentation Status:", {
      currentStatus: presentation.status,
      currentType: presentation.type,
      userRole: session.user.role
    });

    // For original presentations
    if (presentation.type === "original") {
      // Only admin/sub-admin can approve to admin_approved
      if (
        (session.user.role === "sub_admin" || session.user.role === "admin") &&
        (presentation.status === "pending" || presentation.status === "changes_requested")
      ) {
        allowed = true;
        newStatus = "admin_approved";
      }
      // Super admin can approve admin_approved to approved
      else if (
        session.user.role === "super_admin" &&
        presentation.status === "admin_approved"
      ) {
        allowed = true;
        newStatus = "approved";
      }
    }
    // For delivered/revised presentations - any role can approve directly to approved
    else if (
      presentation.type === "revised" &&
      (presentation.status === "pending" || presentation.status === "changes_requested") &&
      (session.user.role === "salesperson" || session.user.role === "sub_admin" || session.user.role === "admin" || session.user.role === "super_admin")
    ) {
      allowed = true;
      newStatus = "approved";
      console.log("Approving revised file");
    } else {
      console.log("No approval condition met");
      return NextResponse.json({ error: "Cannot approve presentation" }, { status: 403 });
    }

    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Update status
    console.log("Updating presentation status", {
      presentationId,
      oldStatus: presentation.status,
      newStatus,
      type: presentation.type
    });
    await query(
      "UPDATE presentations SET status = $1 WHERE presentation_id = $2",
      [newStatus, presentationId]
    );

    // Log in approval_history
    await query(
      `INSERT INTO approval_history (presentation_id, approved_by, approval_status) VALUES ($1, $2, $3)`,
      [presentationId, session.user.user_id, newStatus]
    );

    // Log in audit_log with file_type
    await query(
      `INSERT INTO audit_log (user_id, action, presentation_id, file_type) VALUES ($1, $2, $3, $4)`,
      [session.user.user_id, "approved", presentationId, "delivered"]
    );

    return NextResponse.json({ success: true, status: newStatus });
  } catch (error) {
    console.error("Error approving presentation:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
