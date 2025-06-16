import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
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
  const { presentation_id, comment_text, file_type = 'delivered' } = await request.json();
  if (!presentation_id || !comment_text) {
    console.log("[comments][POST] Missing fields", { presentation_id, comment_text });
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }
  
  // Validate file_type field
  if (file_type !== 'source' && file_type !== 'delivered') {
    console.log("[comments][POST] Invalid file_type", { file_type });
    return NextResponse.json({ error: "Invalid file_type. Must be 'source' or 'delivered'" }, { status: 400 });
  }
  try {
    // First, insert the comment
    const result = await query(
      `INSERT INTO presentation_comments (presentation_id, user_id, comment_text, file_type) VALUES ($1, $2, $3, $4) RETURNING *`,
      [presentation_id, session.user.user_id, comment_text, file_type]
    );
    
    // Second, automatically update the presentation status to "changes_requested"
    // when someone adds a comment - this helps streamline the workflow
    // Super admins are exempt from this behavior - they can add comments without changing status
    const userRole = session.user.role || '';
    const isSuperAdmin = userRole.toLowerCase() === 'super_admin';
    
    if (file_type === 'delivered' && !isSuperAdmin) {
      // Only change status for delivered file comments and non-super-admin users
      await query(
        `UPDATE presentations SET status = $1 WHERE presentation_id = $2`,
        ['changes_requested', presentation_id]
      );
      
      // Log the status change in audit_log
      const userId = session.user.user_id || session.user.id;
      await query(
        `INSERT INTO audit_log (user_id, action, presentation_id, file_type) 
         VALUES ($1, $2, $3, $4)`,
        [userId, 'requested_changes', presentation_id, file_type]
      );
      
      console.log("[comments][POST] Updated presentation status to 'changes_requested'", {
        presentation_id,
        user_id: userId
      });
    } else if (isSuperAdmin) {
      console.log("[comments][POST] Super admin comment added without status change", {
        presentation_id,
        user_id: session.user.user_id || session.user.id
      });
    }
    
    console.log("[comments][POST] Comment saved", {
      presentation_id,
      user_id: session.user.user_id,
      comment_text,
      result: result.rows[0]
    });
    
    return NextResponse.json({ 
      success: true, 
      comment: result.rows[0],
      status_updated: (file_type === 'delivered' && !isSuperAdmin) ? 'changes_requested' : null
    });
  } catch (err) {
    console.error("[comments][POST] DB error", err);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}