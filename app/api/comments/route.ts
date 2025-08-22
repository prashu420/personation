import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const presentation_id = url.searchParams.get("presentation_id");
  if (!presentation_id) {
    return NextResponse.json({ comments: [] });
  }
  const result = await query(
    `SELECT pc.comment_id, pc.presentation_id, pc.user_id, pc.comment_text, pc.created_at, u.username, u.email, u.role
     FROM presentation_comments pc
     JOIN users u ON pc.user_id = u.user_id
     WHERE pc.presentation_id = $1
     ORDER BY pc.created_at ASC`,
    [presentation_id]
  );
  return NextResponse.json({ comments: result.rows });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    console.log("[comments][POST] No session or user");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { presentation_id, comment_text, file_type } = await request.json();
  if (!presentation_id || !comment_text) {
    console.log("[comments][POST] Missing fields", { presentation_id, comment_text });
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  // Determine file_type automatically if not provided
  let finalFileType = file_type;
  if (!finalFileType) {
    // Check if presentation has delivered file to determine file_type
    const presentationCheck = await query(
      `SELECT delivered_file_name FROM presentations WHERE presentation_id = $1`,
      [presentation_id]
    );

    if (presentationCheck.rows.length > 0) {
      finalFileType = presentationCheck.rows[0].delivered_file_name ? 'delivered' : 'source';
    } else {
      finalFileType = 'source'; // Default to source if presentation not found
    }
  }

  // Validate file_type field
  if (finalFileType !== 'source' && finalFileType !== 'delivered') {
    console.log("[comments][POST] Invalid file_type", { file_type: finalFileType });
    return NextResponse.json({ error: "Invalid file_type. Must be 'source' or 'delivered'" }, { status: 400 });
  }
  try {
    // First, insert the comment
    const result = await query(
      `INSERT INTO presentation_comments (presentation_id, user_id, comment_text, file_type) VALUES ($1, $2, $3, $4) RETURNING *`,
      [presentation_id, session.user.user_id, comment_text, finalFileType]
    );
    
    // First, check if the presentation has a delivered file
    // Only change status to "changes_requested" if a delivered file exists
    const userRole = session.user.role || '';
    const isSuperAdmin = userRole.toLowerCase() === 'super_admin';
    const userId = session.user.user_id || session.user.id;
    
    // Check if the presentation has a delivered file or is marked as delivered_via_email
    const deliveredFileCheck = await query(
      `SELECT delivered_file_path, status FROM presentations WHERE presentation_id = $1`,
      [presentation_id]
    );

    const hasDeliveredFile = deliveredFileCheck.rows.length > 0 &&
                           deliveredFileCheck.rows[0].delivered_file_path !== null;
    const isDeliveredViaEmail = deliveredFileCheck.rows.length > 0 &&
                               deliveredFileCheck.rows[0].status === 'delivered_via_email';

    // Only change status if:
    // 1. There's a delivered file OR it's delivered_via_email
    // 2. The user is not a super_admin
    // 3. The comment is on a delivered file
    if ((hasDeliveredFile || isDeliveredViaEmail) && finalFileType === 'delivered' && !isSuperAdmin) {
      // Change status to "changes_requested"
      await query(
        `UPDATE presentations SET status = $1 WHERE presentation_id = $2`,
        ['changes_requested', presentation_id]
      );
      
      // Log the status change in audit_log
      await query(
        `INSERT INTO audit_log (user_id, action, presentation_id, file_type)
         VALUES ($1, $2, $3, $4)`,
        [userId, 'requested_changes', presentation_id, finalFileType]
      );
      
      console.log("[comments][POST] Updated presentation status to 'changes_requested'", {
        presentation_id,
        user_id: userId,
        hasDeliveredFile: true
      });
    } else {
      // Just log that a comment was added without status change
      console.log("[comments][POST] Comment added without status change", {
        presentation_id,
        user_id: userId,
        role: userRole,
        hasDeliveredFile: hasDeliveredFile
      });
    }
    
    console.log("[comments][POST] Comment saved", {
      presentation_id,
      user_id: session.user.user_id,
      comment_text,
      result: result.rows[0]
    });

    // Send email notification for the comment asynchronously (don't wait for it)
    setImmediate(async () => {
      try {
        const { notifyCommentAdded } = await import('@/lib/email');
        // Determine if this is a change request (comment on delivered file by non-super admin that changes status)
        const isChangeRequest = (hasDeliveredFile || isDeliveredViaEmail) && finalFileType === 'delivered' && !isSuperAdmin;

        await notifyCommentAdded(
          presentation_id,
          comment_text,
          finalFileType,
          session.user.user_id,
          isChangeRequest
        );
      } catch (emailError) {
        console.error('Error sending comment email notification:', emailError);
        // Email failure doesn't affect the comment
      }
    });

    return NextResponse.json({
      success: true,
      comment: result.rows[0],
      status_updated: (finalFileType === 'delivered' && !isSuperAdmin) ? 'changes_requested' : null
    });
  } catch (err) {
    console.error("[comments][POST] DB error", err);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}