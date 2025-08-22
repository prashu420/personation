import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      filePath,
      originalFileName,
      originalPresentationId
    } = await request.json();

    if (!filePath || !originalFileName || !originalPresentationId) {
      return NextResponse.json({ 
        error: "Missing required fields: filePath, originalFileName, originalPresentationId" 
      }, { status: 400 });
    }

    console.log(`[REVISED-METADATA] Saving revised file metadata for presentation ${originalPresentationId}`);
    console.log(`[REVISED-METADATA] File: ${originalFileName} -> ${filePath}`);

    // Get original presentation details
    const originalPresentation = await query(
      `SELECT salesperson_id, source_file_name, source_file_path, expected_delivery_date, timezone, end_client, notes FROM presentations WHERE presentation_id = $1`,
      [originalPresentationId]
    );

    if (originalPresentation.rows.length === 0) {
      return NextResponse.json({
        error: "Original presentation not found"
      }, { status: 404 });
    }

    const {
      salesperson_id,
      expected_delivery_date,
      timezone,
      end_client,
      notes
    } = originalPresentation.rows[0];

    // Update the existing presentation with revised file details
    const updateQuery = `
      UPDATE presentations SET
        delivered_file_name = $1,
        delivered_file_path = $2,
        delivered_upload_date = NOW(),
        delivered_by = $3,
        status = 'delivered'
      WHERE presentation_id = $4
      RETURNING *;
    `;

    const values = [
      originalFileName,         // delivered_file_name
      filePath,                // delivered_file_path (GCS path)
      session.user.id,          // delivered_by (super admin)
      originalPresentationId    // presentation_id to update
    ];

    const result = await query(updateQuery, values);
    console.log('[REVISED-METADATA] Updated existing presentation ID:', originalPresentationId, 'with revised file');

    // Send email notification (same as existing logic)
    try {
      const { notifyDeliveredFileUploaded } = await import('@/lib/email');
      await notifyDeliveredFileUploaded(parseInt(originalPresentationId), session.user.id);
    } catch (emailError) {
      console.error('Error sending email notification:', emailError);
      // Don't fail the metadata save if email fails
    }

    // Create notifications for the notification bell
    try {
      console.log('[REVISED-METADATA] Creating notifications for revised file upload');

      // Get presentation details to find salesperson and admin/sub-admin users
      const presentationDetails = await query(
        `SELECT p.salesperson_id, p.source_file_name, u.department_id, u.region_id
         FROM presentations p
         JOIN users u ON p.salesperson_id = u.user_id
         WHERE p.presentation_id = $1`,
        [originalPresentationId]
      );

      if (presentationDetails.rows.length > 0) {
        const { salesperson_id, source_file_name, department_id, region_id } = presentationDetails.rows[0];

        // Get admin and sub-admin users from the same region
        const adminResult = await query(
          `SELECT user_id FROM users
           WHERE role IN ('admin', 'sub_admin')
           AND region_id = $1
           AND is_active = true`,
          [region_id]
        );

        const adminIds = adminResult.rows.map(row => row.user_id);
        const userIds = [salesperson_id, ...adminIds];

        console.log(`[REVISED-METADATA] Creating notifications for users: ${userIds.join(', ')}`);

        // Create notification message
        const message = `A new delivered file "${originalFileName}" has been uploaded for presentation "${source_file_name}" by Super Admin`;

        // Create notifications for each user
        for (const userId of userIds) {
          // Check for existing notification to avoid duplicates
          const existingNotification = await query(
            `SELECT notification_id FROM notifications
             WHERE user_id = $1 AND presentation_id = $2 AND notification_type = $3
             AND message = $4 AND created_at > NOW() - INTERVAL '1 minute'`,
            [userId, originalPresentationId, "delivered_file", message]
          );

          if (existingNotification.rows.length === 0) {
            await query(
              `INSERT INTO notifications (user_id, message, notification_type, presentation_id, is_read, created_at)
               VALUES ($1, $2, $3, $4, $5, NOW())`,
              [userId, message, "delivered_file", originalPresentationId, false]
            );
            console.log(`[REVISED-METADATA] Notification created for user ${userId}`);
          } else {
            console.log(`[REVISED-METADATA] Skipping duplicate notification for user ${userId}`);
          }
        }

        console.log(`[REVISED-METADATA] Successfully created notifications for ${userIds.length} users`);
      }
    } catch (notifyError) {
      console.error('[REVISED-METADATA] Error creating notifications:', notifyError);
      // Don't fail the upload if notifications fail
    }

    return NextResponse.json({
      message: 'Revised presentation uploaded successfully',
      data: {
        id: parseInt(originalPresentationId),
        originalPresentationId: originalPresentationId
      }
    }, { status: 200 });

  } catch (error) {
    console.error('Error saving revised presentation metadata:', error);
    return NextResponse.json({ 
      error: 'Failed to save revised presentation metadata',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
