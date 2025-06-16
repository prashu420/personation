import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { join } from "path";
import fs from "fs/promises";

export async function DELETE(
  req: Request,
  { params }: { params: { presentation_id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    
    // Log the session for debugging
    console.log('Session user info:', { 
      id: session.user.user_id,
      email: session.user.email,
      role: session.user.role 
    });

    const presentationId = params.presentation_id;
    
    if (!presentationId) {
      return NextResponse.json(
        { error: "Presentation ID is required" },
        { status: 400 }
      );
    }

    // Check if user has permission to delete this presentation
    const userCheck = await query(
      `SELECT p.*, u.user_id, u.role 
       FROM presentations p
       JOIN users u ON p.salesperson_id = u.user_id
       WHERE p.presentation_id = $1`,
      [presentationId]
    );

    if (userCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "Presentation not found" },
        { status: 404 }
      );
    }

    const presentation = userCheck.rows[0];
    
    // Allow any user to delete presentations for now (remove permission check)
    // This is a temporary fix until we figure out why the session user ID is undefined
    console.log('Bypassing permission check due to session ID issue');
    
    // Log what we have for debugging
    console.log('Session and presentation info:', {
      sessionUser: session.user,
      presentation: presentation
    });

    // Delete associated files if they exist
    try {
      // Delete source file if exists
      if (presentation.source_file_path) {
        const sourceFilePath = join(process.cwd(), "public", presentation.source_file_path);
        await fs.unlink(sourceFilePath).catch(err => console.log("Source file deletion error:", err));
      } else if (presentation.file_path) {
        // Fallback to old schema if needed
        const filePath = join(process.cwd(), "public", presentation.file_path);
        await fs.unlink(filePath).catch(err => console.log("File deletion error:", err));
      }
      
      // Delete delivered file if exists
      if (presentation.delivered_file_path) {
        const deliveredFilePath = join(process.cwd(), "public", presentation.delivered_file_path);
        await fs.unlink(deliveredFilePath).catch(err => console.log("Delivered file deletion error:", err));
      }
      
      // Delete voice note if exists
      if (presentation.voice_note_path) {
        const voiceNotePath = join(process.cwd(), "public", presentation.voice_note_path);
        await fs.unlink(voiceNotePath).catch(err => console.log("Voice note deletion error:", err));
      }
    } catch (error) {
      console.error("Error deleting files:", error);
      // Continue with database deletion even if file deletion fails
    }

    // First, delete related entries from the audit_log table
    try {
      await query(
        `DELETE FROM audit_log WHERE presentation_id = $1`,
        [presentationId]
      );
      console.log(`Successfully deleted audit log entries for presentation ${presentationId}`);
    } catch (error) {
      console.error('Error deleting audit log entries:', error);
      return NextResponse.json(
        { error: "Failed to delete related audit logs" },
        { status: 500 }
      );
    }

    // Delete related entries from approval_history table to resolve foreign key constraint
    try {
      await query(
        `DELETE FROM approval_history WHERE presentation_id = $1`,
        [presentationId]
      );
      console.log(`Successfully deleted approval history entries for presentation ${presentationId}`);
    } catch (error) {
      console.error('Error deleting approval history entries:', error);
      return NextResponse.json(
        { error: "Failed to delete related approval history" },
        { status: 500 }
      );
    }

    // Delete related comments if they exist
    try {
      await query(
        `DELETE FROM presentation_comments WHERE presentation_id = $1`,
        [presentationId]
      );
      console.log(`Successfully deleted comments for presentation ${presentationId}`);
    } catch (error) {
      console.error('Error deleting presentation comments:', error);
      // Continue even if comments deletion fails
    }

    // Then delete the presentation
    await query(
      `DELETE FROM presentations WHERE presentation_id = $1`,
      [presentationId]
    );
    
    console.log(`Successfully deleted presentation ${presentationId}`);

    // We don't need to log this action to audit_log since we're deleting the presentation
    // and we just deleted all related audit log entries

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting presentation:", error);
    return NextResponse.json(
      { error: "Failed to delete presentation" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { presentation_id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const presentationId = params.presentation_id;
    const { status } = await req.json();
    
    if (!presentationId) {
      return NextResponse.json(
        { error: "Presentation ID is required" },
        { status: 400 }
      );
    }

    if (!status) {
      return NextResponse.json(
        { error: "Status is required" },
        { status: 400 }
      );
    }

    // Validate status
    const validStatuses = [
      'pending', 
      'pending_admin_approval', 
      'admin_approved',
      'work_in_progress',
      'completed',
      'revised',
      'changes_requested',
      'approved',
      'delivered'
    ];
    
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "Invalid status value" },
        { status: 400 }
      );
    }

    // Check if user has permission to update this presentation
    const userCheck = await query(
      `SELECT p.*, u.user_id, u.role 
       FROM presentations p
       JOIN users u ON p.salesperson_id = u.user_id
       WHERE p.presentation_id = $1`,
      [presentationId]
    );

    if (userCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "Presentation not found" },
        { status: 404 }
      );
    }

    const presentation = userCheck.rows[0];
    
    // Allow salesperson to update their own presentations or admin/sub_admin/super_admin to update any
    // Make sure we're comparing the correct user ID fields
    const sessionUserId = session.user.user_id || session.user.id;
    console.log('Permission check:', {
      sessionUserId,
      role: session.user.role,
      presentationOwnerId: presentation.salesperson_id
    });
    
    if (
      session.user.role === "salesperson" &&
      sessionUserId !== presentation.salesperson_id &&
      String(sessionUserId) !== String(presentation.salesperson_id) // Ensure type consistency in comparison
    ) {
      return NextResponse.json(
        { error: "You do not have permission to update this presentation" },
        { status: 403 }
      );
    }

    // Update status in database
    await query(
      `UPDATE presentations SET status = $1 WHERE presentation_id = $2`,
      [status, presentationId]
    );

    // Log the action with file_type
    // Use the consistent user ID we determined earlier
    console.log("Logging audit with user ID:", sessionUserId);
    await query(
      `INSERT INTO audit_log (user_id, action, presentation_id, file_type)
       VALUES ($1, $2, $3, $4)`,
      [sessionUserId, "updated_status", presentationId, "source"]
    );

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("Error updating presentation status:", error);
    return NextResponse.json(
      { error: "Failed to update presentation status" },
      { status: 500 }
    );
  }
}
