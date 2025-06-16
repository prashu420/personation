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

    // Request changes logic based on role and status
    let allowed = false;
    if (
      session.user.role === "salesperson" &&
      presentation.salesperson_id === session.user.user_id &&
      presentation.status === "delivered"
    ) {
      allowed = true;
    } else if (
      (session.user.role === "sub_admin" || session.user.role === "admin") &&
      (presentation.status === "pending" || presentation.status === "delivered")
    ) {
      allowed = true;
    }

    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Update status
    await query(
      "UPDATE presentations SET status = $1 WHERE presentation_id = $2",
      ["changes_requested", presentationId]
    );

    // Log in approval_history
    await query(
      `INSERT INTO approval_history (presentation_id, approved_by, approval_status, notes, file_type) VALUES ($1, $2, $3, $4, $5)`,
      [presentationId, session.user.user_id, "changes_requested", comment || null, "delivered"]
    );

    // Log in audit_log with file_type
    await query(
      `INSERT INTO audit_log (user_id, action, presentation_id, file_type) VALUES ($1, $2, $3, $4)`,
      [session.user.user_id, "changes_requested", presentationId, "delivered"]
    );

    // Add comment if provided
    if (comment) {
      await query(
        `INSERT INTO presentation_comments (presentation_id, user_id, comment_text) VALUES ($1, $2, $3)`,
        [presentationId, session.user.user_id, comment]
      );
    }

    return NextResponse.json({ success: true, status: "changes_requested" });
  } catch (error) {
    console.error("Error requesting changes:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
