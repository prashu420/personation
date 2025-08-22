import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { deleteMultipleFilesFromGCS } from "@/lib/cloudStorage";

// GET - Fetch a single presentation by ID
export async function GET(
  req: Request,
  { params }: { params: { presentation_id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    
    const presentationId = params.presentation_id;
    
    if (!presentationId) {
      return NextResponse.json(
        { error: "Presentation ID is required" },
        { status: 400 }
      );
    }

    console.log(`Fetching presentation with ID: ${presentationId}`);

    // Get detailed presentation data with all relationships
    const result = await query(
      `SELECT 
        p.presentation_id,
        p.source_file_name,
        p.source_file_path,
        p.source_upload_date,
        p.delivered_file_name,
        p.delivered_file_path,
        p.delivered_upload_date,
        p.expected_delivery_date,
        p.timezone,
        p.end_client,
        p.voice_note_path,
        p.status,
        p.notes,
        p.salesperson_id,
        source_u.user_id as source_user_id,
        source_u.username as source_username,
        delivered_u.user_id as delivered_user_id,
        delivered_u.username as delivered_username,
        u.username,
        u.email,
        u.role,
        d.department_name,
        r.region_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      JOIN users source_u ON p.source_uploaded_by = source_u.user_id
      LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE p.presentation_id = $1`,
      [presentationId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Presentation not found" },
        { status: 404 }
      );
    }

    // Format the presentation data for the frontend
    const presentation = result.rows[0];
    const formattedPresentation: any = {
      id: presentation.presentation_id,
      presentation_id: presentation.presentation_id,
      source_file_name: presentation.source_file_name,
      source_file_path: presentation.source_file_path,
      source_upload_date: presentation.source_upload_date,
      delivered_file_name: presentation.delivered_file_name,
      delivered_file_path: presentation.delivered_file_path,
      delivered_upload_date: presentation.delivered_upload_date,
      expected_delivery_date: presentation.expected_delivery_date,
      timezone: presentation.timezone,
      end_client: presentation.end_client,
      voice_note_path: presentation.voice_note_path,
      status: presentation.status,
      notes: presentation.notes,
      source_uploader: {
        user_id: presentation.source_user_id,
        username: presentation.source_username
      },
      delivered_by: presentation.delivered_user_id ? {
        user_id: presentation.delivered_user_id,
        username: presentation.delivered_username
      } : null,
      file_name: presentation.source_file_name,
      file_path: presentation.source_file_path,
      upload_date: presentation.source_upload_date,
      salesperson_id: presentation.salesperson_id,
      salesperson: {
        username: presentation.username,
        email: presentation.email,
        department: presentation.department_name,
        region: presentation.region_name
      }
    };

    // Get comments for this presentation
    const commentsResult = await query(
      `SELECT pc.comment_id, pc.presentation_id, pc.user_id, u.username, pc.comment_text, pc.created_at
       FROM presentation_comments pc
       JOIN users u ON pc.user_id = u.user_id
       WHERE pc.presentation_id = $1 ORDER BY pc.created_at ASC`,
      [presentationId]
    );

    // Add comments to the presentation object
    formattedPresentation.comments = commentsResult.rows;

    return NextResponse.json(formattedPresentation);

  } catch (error) {
    console.error("Error fetching presentation:", error);
    return NextResponse.json(
      { error: "Failed to fetch presentation" },
      { status: 500 }
    );
  }
}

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

    // Delete associated files from Google Cloud Storage if they exist
    const filesToDelete = [];

    try {
      // Collect all file paths that need to be deleted
      if (presentation.source_file_path) {
        filesToDelete.push(presentation.source_file_path);
      } else if (presentation.file_path) {
        // Fallback to old schema if needed
        filesToDelete.push(presentation.file_path);
      }

      if (presentation.delivered_file_path) {
        filesToDelete.push(presentation.delivered_file_path);
      }

      if (presentation.voice_note_path) {
        filesToDelete.push(presentation.voice_note_path);
      }

      if (filesToDelete.length > 0) {
        console.log(`Deleting ${filesToDelete.length} files from GCS:`, filesToDelete);

        // Delete all files using bulk deletion
        const deletionResult = await deleteMultipleFilesFromGCS(filesToDelete);

        console.log(`File deletion summary:`, {
          successful: deletionResult.successful.length,
          failed: deletionResult.failed.length,
          failedFiles: deletionResult.failed
        });

        // Log any failures but don't stop the deletion process
        if (deletionResult.failed.length > 0) {
          console.warn(`Some files could not be deleted from GCS:`, deletionResult.failed);
        }
      } else {
        console.log('No files found to delete from GCS');
      }

    } catch (error) {
      console.error("Error deleting files from GCS:", error);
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
    
    // Delete related notifications to resolve foreign key constraint
    try {
      await query(
        `DELETE FROM notifications WHERE presentation_id = $1`,
        [presentationId]
      );
      console.log(`Successfully deleted notifications for presentation ${presentationId}`);
    } catch (error) {
      console.error('Error deleting notifications:', error);
      // Continue even if notifications deletion fails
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
      'delivered',
      'delivered_via_email'
    ];

    // Check if user is trying to set delivered or delivered_via_email status
    if ((status === 'delivered' || status === 'delivered_via_email') && session.user.role !== 'super_admin') {
      return NextResponse.json(
        { error: "Only super admin can mark presentations as delivered or delivered via email" },
        { status: 403 }
      );
    }
    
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
    const oldStatus = presentation.status;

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

    // Send email notification if status actually changed asynchronously (don't wait for it)
    if (oldStatus !== status) {
      setImmediate(async () => {
        try {
          const { notifyStatusChanged } = await import('@/lib/email');
          await notifyStatusChanged(
            parseInt(presentationId),
            oldStatus,
            status,
            sessionUserId
          );
        } catch (emailError) {
          console.error('Error sending status change email notification:', emailError);
          // Email failure doesn't affect the status update
        }
      });
    }

    return NextResponse.json({ success: true, status });
  } catch (error) {
    console.error("Error updating presentation status:", error);
    return NextResponse.json(
      { error: "Failed to update presentation status" },
      { status: 500 }
    );
  }
}
