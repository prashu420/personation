import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { presentation_id, notes } = await req.json();
    
    if (!presentation_id) {
      return NextResponse.json({ error: "Missing presentation_id" }, { status: 400 });
    }

    // Get current presentation status
    const currentStatusResult = await query(
      "SELECT status, salesperson_id FROM presentations WHERE presentation_id = $1",
      [presentation_id]
    );

    if (currentStatusResult.rows.length === 0) {
      return NextResponse.json({ error: "Presentation not found" }, { status: 404 });
    }

    const currentStatus = currentStatusResult.rows[0].status;
    const salespersonId = currentStatusResult.rows[0].salesperson_id;
    
    console.log(`Approving presentation ${presentation_id}, current status: ${currentStatus}`);
    
    // Determine the new status based on role and current status
    let newStatus = currentStatus;
    let action = 'approved';
    
    // Simplified approval logic - no longer depends on presentation type
    if (session.user.role === 'admin' || session.user.role === 'sub_admin') {
      // Admin/Sub-Admin can approve presentations
      if (currentStatus === 'pending' || currentStatus === 'pending_admin_approval' || currentStatus === 'changes_requested') {
        newStatus = 'admin_approved';
        action = 'admin_approved';
        console.log(`Admin/Sub-Admin approving presentation ${presentation_id} to status: ${newStatus}`);
      } else if (currentStatus === 'delivered') {
        newStatus = 'approved';
        action = 'approved';
        console.log(`Admin/Sub-Admin giving final approval to delivered presentation ${presentation_id}`);
      }
    } else if (session.user.role === 'salesperson' && session.user.id === salespersonId) {
      // Allow salesperson to approve their own delivered presentations
      console.log(`Salesperson attempting to approve their own presentation ${presentation_id}`);
      if (currentStatus === 'delivered') {
        newStatus = 'approved';
        action = 'salesperson_approved';
        console.log(`Salesperson giving final approval to delivered presentation ${presentation_id}`);
      }
    }

    if (newStatus === currentStatus) {
      return NextResponse.json({ error: "Not authorized to approve this presentation" }, { status: 403 });
    }

    // Update the presentation status
    await query(
      "UPDATE presentations SET status = $1 WHERE presentation_id = $2",
      [newStatus, presentation_id]
    );

    // Record in approval history
    await query(
      `INSERT INTO approval_history 
       (presentation_id, approved_by, approval_status, notes, file_type) 
       VALUES ($1, $2, $3, $4, $5)`,
      [presentation_id, session.user.id, newStatus, notes || null, 'source']
    );

    // Add to audit log
    await query(
      `INSERT INTO audit_log
       (user_id, action, presentation_id, file_type)
       VALUES ($1, $2, $3, $4)`,
      [session.user.id, action, presentation_id, 'source']
    );

    // Send email notification for status change asynchronously (don't wait for it)
    setImmediate(async () => {
      try {
        const { notifyStatusChanged } = await import('@/lib/email');
        await notifyStatusChanged(
          parseInt(presentation_id),
          currentStatus,
          newStatus,
          session.user.id
        );
      } catch (emailError) {
        console.error('Error sending approval email notification:', emailError);
        // Email failure doesn't affect the approval
      }
    });

    return NextResponse.json({
      success: true,
      newStatus
    });
  } catch (error) {
    console.error("Error approving presentation:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
} 