import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { uploadFileToGCS } from "@/lib/cloudStorage";



export async function POST(request: Request) {
  try {
    console.log("Starting revised presentation upload process");
    
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      console.log("Unauthorized upload attempt - no session");
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.user.role !== "super_admin") {
      console.log(`Forbidden access attempt by role: ${session.user.role}`);
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    console.log(`User authenticated: ${session.user.email}, role: ${session.user.role}`);
    
    const formData = await request.formData();
    const file = formData.get("file") as any; // Use any instead of File to avoid 'File is not defined' error
    const originalPresentationId = formData.get("originalPresentationId") as string;

    if (!file || !originalPresentationId) {
      console.log("Missing required fields: file or original presentation ID");
      return NextResponse.json(
        { error: "File and original presentation ID are required" },
        { status: 400 }
      );
    }

    console.log(`File received: ${file.name}, size: ${file.size} bytes`);
    console.log(`Original presentation ID: ${originalPresentationId}`);

    // Get original presentation details from the unified schema
    const originalPresentation = await query(
      `SELECT salesperson_id, source_file_name, source_file_path FROM presentations WHERE presentation_id = $1`,
      [originalPresentationId]
    );

    if (originalPresentation.rows.length === 0) {
      console.log(`Original presentation not found: ${originalPresentationId}`);
      return NextResponse.json(
        { error: "Original presentation not found" },
        { status: 404 }
      );
    }

    console.log(`Found original presentation for salesperson: ${originalPresentation.rows[0].salesperson_id}`);

    // Ready to upload to Google Cloud Storage

    // Upload revised presentation to Google Cloud Storage
    const presentationFileName = `${Date.now()}-${file.name}`;
    const fileBuffer = Buffer.from(await file.arrayBuffer());

    console.log(`Uploading revised presentation to GCS: ${presentationFileName}`);
    const gcsFilePath = await uploadFileToGCS(fileBuffer, presentationFileName, 'revised');
    console.log(`Revised presentation uploaded to GCS: ${gcsFilePath}`);

    // File successfully uploaded to GCS, continue with database update

    // Get current presentation status to determine new status
    const statusResult = await query(
      `SELECT status FROM presentations WHERE presentation_id = $1`,
      [originalPresentationId]
    );
    
    const currentStatus = statusResult.rows[0]?.status;
    console.log(`Current presentation status: ${currentStatus}`);
    
    // Update the presentation with delivered file info
    // If this is a reupload for changes_requested, keep track of it
    console.log(`Updating presentation with delivered file path: ${gcsFilePath}`);
    // For both new uploads and resubmissions after changes_requested, 
    // we set the status to 'delivered'
    const result = await query(
      `UPDATE presentations SET
        delivered_file_name = $1,
        delivered_file_path = $2,
        delivered_upload_date = NOW(),
        delivered_by = $3,
        status = 'delivered'
      WHERE presentation_id = $4
      RETURNING presentation_id`,
      [
        file.name,
        gcsFilePath, // Use GCS path instead of local path
        session.user.user_id,
        originalPresentationId
      ]
    );

    const presentationId = result.rows[0].presentation_id;
    console.log(`Presentation updated with delivered file. Presentation ID: ${presentationId}`);

    // Create appropriate log entry message based on status
    let actionMessage = 'Delivered file uploaded';
    let auditAction = 'uploaded_delivered';

    if (currentStatus === 'changes_requested') {
      actionMessage = 'New file uploaded after changes were requested';
      auditAction = 'reuploaded_after_changes';
    }

    // Send email notification for delivered file upload asynchronously (don't wait for it)
    setImmediate(async () => {
      try {
        const { notifyDeliveredFileUploaded } = await import('@/lib/email');
        await notifyDeliveredFileUploaded(presentationId, session.user.user_id);
      } catch (emailError) {
        console.error('Error sending delivered file email notification:', emailError);
        // Email failure doesn't affect the upload
      }
    });
    
    // Record in approval history with file_type
    await query(
      `INSERT INTO approval_history 
       (presentation_id, approved_by, approval_status, notes, file_type) 
       VALUES ($1, $2, $3, $4, $5)`,
      [originalPresentationId, session.user.user_id, 'delivered', actionMessage, 'delivered']
    );

    // Add to audit log with file_type
    await query(
      `INSERT INTO audit_log 
       (user_id, action, presentation_id, file_type) 
       VALUES ($1, $2, $3, $4)`,
      [session.user.user_id, auditAction, originalPresentationId, 'delivered']
    );
    
    // Get detailed presentation data for notification
    console.log('Fetching detailed presentation data for notifications...');
    const presentationDetailsResult = await query(
      `SELECT 
         p.presentation_id,
         p.source_file_name,
         p.salesperson_id,
         s.username as salesperson_username
       FROM presentations p
       JOIN users s ON p.salesperson_id = s.user_id
       WHERE p.presentation_id = $1`,
      [originalPresentationId]
    );
    
    if (presentationDetailsResult.rows.length > 0) {
      const presentationDetails = presentationDetailsResult.rows[0];
      console.log('Presentation details for notification:', presentationDetails);
      
      try {
        // Get admin and sub-admin user IDs
        const adminIdsResult = await query(
          `SELECT user_id FROM users WHERE (role = 'admin' OR role = 'sub_admin') AND is_active = true`,
          []
        );
        
        const adminIds = adminIdsResult.rows.map(row => row.user_id);
        const salespersonId = presentationDetails.salesperson_id;
        
        // Create a Set to ensure unique user IDs and avoid duplicates
        const uniqueUserIds = new Set();
        
        // Add the salesperson first
        uniqueUserIds.add(salespersonId);
        
        // Add all admin and sub-admin IDs (Set will automatically handle duplicates)
        adminIds.forEach(id => uniqueUserIds.add(id));
        
        // Convert back to array
        const userIds = Array.from(uniqueUserIds);
        console.log(`Creating notifications for unique users: ${userIds.join(', ')}`);
        
        // Create notification message
        const fileName = file.name;
        const message = `A new delivered file "${fileName}" has been uploaded for presentation "${presentationDetails.source_file_name}" by Super Admin`;
        
        // Before inserting, check if a duplicate notification already exists
        for (const userId of userIds) {
          // Check for existing notifications with same content in the last 5 minutes
          const existingNotification = await query(
            `SELECT notification_id FROM notifications 
             WHERE user_id = $1 AND presentation_id = $2 AND message = $3 
             AND created_at > NOW() - INTERVAL '5 minutes'`,
            [userId, originalPresentationId, message]
          );
          
          // Only insert if no duplicate found
          if (existingNotification.rows.length === 0) {
            try {
              await query(
                `INSERT INTO notifications (user_id, message, notification_type, presentation_id, is_read, created_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())`,
                [userId, message, "delivered_file", originalPresentationId, false]
              );
              console.log(`Notification created for user ${userId}`);
            } catch (notifError) {
              console.error(`Error creating notification for user ${userId}:`, notifError);
            }
          } else {
            console.log(`Skipping duplicate notification for user ${userId}`);
          }
        }
        
        console.log(`Successfully created ${userIds.length} notifications`);
      } catch (notifyError) {
        // Log error but don't fail the overall request
        console.error('Error creating notifications:', notifyError);
      }
    }

    return NextResponse.json({
      message: "Delivered file uploaded successfully",
      presentationId: presentationId
    });
  } catch (error) {
    console.error("Error uploading revised presentation:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
} 