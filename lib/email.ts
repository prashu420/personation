import nodemailer from 'nodemailer';
import { query } from './db';

// Email configuration
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '465'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

// Verify transporter configuration
transporter.verify((error, success) => {
  if (error) {
    console.error('Email transporter configuration error:', error);
  } else {
    console.log('Email transporter is ready to send messages');
  }
});

// Helper function to get role display label
function getRoleDisplayLabel(role: string): string {
  switch (role) {
    case 'salesperson':
      return 'Team Member';
    case 'sub_admin':
      return 'Manager';
    case 'admin':
      return 'Regional Head';
    case 'super_admin':
      return 'Super Admin';
    default:
      return role;
  }
}

// Email templates
export const emailTemplates = {
  presentationUploaded: (data: {
    salespersonName: string;
    fileName: string;
    expectedDeliveryDate: string;
    endClient?: string;
    notes?: string;
  }) => ({
    subject: `New Presentation Uploaded - ${data.fileName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">New Presentation Uploaded</h2>
        <p>A new presentation has been uploaded by <strong>${data.salespersonName}</strong> (Team Member).</p>
        
        <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 15px 0;">
          <h3 style="margin-top: 0; color: #555;">Presentation Details:</h3>
          <p><strong>File Name:</strong> ${data.fileName}</p>
          <p><strong>Expected Delivery Date:</strong> ${data.expectedDeliveryDate}</p>
          ${data.endClient ? `<p><strong>End Client:</strong> ${data.endClient}</p>` : ''}
          ${data.notes ? `<p><strong>Notes:</strong> ${data.notes}</p>` : ''}
        </div>
        
        <p>Please review the presentation and take necessary action.</p>
        <p style="color: #666; font-size: 12px;">This is an automated notification from the Presentation Management System.</p>
      </div>
    `,
  }),

  statusChanged: (data: {
    presentationTitle: string;
    oldStatus: string;
    newStatus: string;
    changedBy: string;
    salespersonName?: string;
  }) => ({
    subject: `Presentation Status Updated - ${data.presentationTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Presentation Status Updated</h2>
        <p>The status of presentation <strong>${data.presentationTitle}</strong> has been updated.</p>
        
        <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 15px 0;">
          <h3 style="margin-top: 0; color: #555;">Status Change Details:</h3>
          <p><strong>Previous Status:</strong> <span style="color: #d32f2f;">${data.oldStatus}</span></p>
          <p><strong>New Status:</strong> <span style="color: #388e3c;">${data.newStatus}</span></p>
          <p><strong>Changed By:</strong> ${data.changedBy}</p>
          ${data.salespersonName ? `<p><strong>Team Member:</strong> ${data.salespersonName}</p>` : ''}
        </div>
        
        <p>Please check the presentation management system for more details.</p>
        <p style="color: #666; font-size: 12px;">This is an automated notification from the Presentation Management System.</p>
      </div>
    `,
  }),

  commentAdded: (data: {
    presentationTitle: string;
    commentBy: string;
    comment: string;
    fileType: string;
    salespersonName?: string;
  }) => ({
    subject: `New Comment Added - ${data.presentationTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">New Comment Added</h2>
        <p>A new comment has been added to presentation <strong>${data.presentationTitle}</strong>.</p>
        
        <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 15px 0;">
          <h3 style="margin-top: 0; color: #555;">Comment Details:</h3>
          <p><strong>Comment By:</strong> ${data.commentBy}</p>
          <p><strong>File Type:</strong> ${data.fileType}</p>
          ${data.salespersonName ? `<p><strong>Team Member:</strong> ${data.salespersonName}</p>` : ''}
          <div style="background-color: #fff; padding: 10px; border-left: 3px solid #2196f3; margin: 10px 0;">
            <strong>Comment:</strong><br>
            ${data.comment}
          </div>
        </div>
        
        <p>Please check the presentation management system for more details.</p>
        <p style="color: #666; font-size: 12px;">This is an automated notification from the Presentation Management System.</p>
      </div>
    `,
  }),

  deliveredFileUploaded: (data: {
    presentationTitle: string;
    fileName: string;
    uploadedBy: string;
    salespersonName: string;
    status?: string;
    endClient?: string;
  }) => ({
    subject: `✅ Delivered File Ready - ${data.presentationTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #4CAF50 0%, #45a049 100%); color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center;">
          <h1 style="margin: 0; font-size: 24px; font-weight: bold;">📁 Delivered File Ready</h1>
        </div>

        <!-- Key Information Box -->
        <div style="background-color: #f8f9fa; border-left: 4px solid #4CAF50; padding: 20px; margin: 0;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
            <div style="flex: 1;">
              <h2 style="margin: 0 0 8px 0; color: #2c3e50; font-size: 20px; font-weight: bold;">
                📋 ${data.presentationTitle}
              </h2>
              ${data.endClient ? `<p style="margin: 0; color: #7f8c8d; font-size: 14px;">Client: ${data.endClient}</p>` : ''}
            </div>
            <div style="background-color: #4CAF50; color: white; padding: 8px 16px; border-radius: 20px; font-weight: bold; font-size: 14px;">
              ${data.status ? data.status.replace(/_/g, ' ').toUpperCase() : 'DELIVERED'}
            </div>
          </div>
        </div>

        <!-- Details Section -->
        <div style="padding: 20px; background-color: #ffffff;">
          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h3 style="margin: 0 0 15px 0; color: #34495e; font-size: 16px; border-bottom: 2px solid #ecf0f1; padding-bottom: 8px;">
              📄 File Details
            </h3>
            <div style="display: grid; gap: 10px;">
              <div style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #ecf0f1;">
                <span style="font-weight: bold; color: #2c3e50;">File Name:</span>
                <span style="color: #34495e;">${data.fileName}</span>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #ecf0f1;">
                <span style="font-weight: bold; color: #2c3e50;">Uploaded By:</span>
                <span style="color: #34495e;">${data.uploadedBy} (Super Admin)</span>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 8px 0;">
                <span style="font-weight: bold; color: #2c3e50;">Team Member:</span>
                <span style="color: #34495e;">${data.salespersonName}</span>
              </div>
            </div>
          </div>

          <div style="background-color: #e8f5e8; border: 1px solid #4CAF50; border-radius: 8px; padding: 15px; text-align: center;">
            <p style="margin: 0; color: #2e7d32; font-weight: bold; font-size: 16px;">
              🎉 The delivered file is now available for review!
            </p>
          </div>
        </div>

        <!-- Footer -->
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 0 0 8px 8px; text-align: center; border-top: 1px solid #dee2e6;">
          <p style="margin: 0; color: #6c757d; font-size: 12px;">
            This is an automated message from AIssyst, please do not reply to this email.
          </p>
        </div>
      </div>
    `,
  }),

  changesRequested: (data: {
    presentationTitle: string;
    requestedBy: string;
    requestedByRole: string;
    comment: string;
    salespersonName: string;
  }) => ({
    subject: `Changes Requested - ${data.presentationTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #d32f2f;">Changes Requested</h2>
        <p>Changes have been requested for the delivered presentation <strong>${data.presentationTitle}</strong>.</p>

        <div style="background-color: #fff3e0; padding: 15px; border-radius: 5px; margin: 15px 0; border-left: 4px solid #ff9800;">
          <h3 style="margin-top: 0; color: #e65100;">Request Details:</h3>
          <p><strong>Requested By:</strong> ${data.requestedBy} (${getRoleDisplayLabel(data.requestedByRole)})</p>
          <p><strong>Team Member:</strong> ${data.salespersonName}</p>
          <div style="background-color: #fff; padding: 10px; border-left: 3px solid #ff9800; margin: 10px 0;">
            <strong>Requested Changes:</strong><br>
            ${data.comment}
          </div>
        </div>

        <p><strong>Action Required:</strong> Please review the feedback and upload a revised version of the presentation.</p>
        <p style="color: #666; font-size: 12px;">This is an automated notification from the Presentation Management System.</p>
      </div>
    `,
  }),
};

// Helper function to get user emails by role
export async function getUserEmailsByRole(roles: string[], excludeUserId?: number) {
  try {
    let whereClause = `role = ANY($1) AND is_active = true`;
    const params: any[] = [roles];
    
    if (excludeUserId) {
      whereClause += ` AND user_id != $2`;
      params.push(excludeUserId);
    }
    
    const result = await query(
      `SELECT email, username, role FROM users WHERE ${whereClause}`,
      params
    );
    
    return result.rows;
  } catch (error) {
    console.error('Error fetching user emails by role:', error);
    return [];
  }
}

// Helper function to get specific user emails
export async function getUserEmailsByIds(userIds: number[]) {
  try {
    if (userIds.length === 0) return [];
    
    const result = await query(
      `SELECT email, username, role FROM users WHERE user_id = ANY($1) AND is_active = true`,
      [userIds]
    );
    
    return result.rows;
  } catch (error) {
    console.error('Error fetching user emails by IDs:', error);
    return [];
  }
}

// Helper function to get presentation details
export async function getPresentationDetails(presentationId: number) {
  try {
    const result = await query(
      `SELECT 
        p.*,
        u_salesperson.username as salesperson_name,
        u_salesperson.email as salesperson_email,
        u_source.username as source_uploaded_by_name,
        u_delivered.username as delivered_by_name
       FROM presentations p
       LEFT JOIN users u_salesperson ON p.salesperson_id = u_salesperson.user_id
       LEFT JOIN users u_source ON p.source_uploaded_by = u_source.user_id
       LEFT JOIN users u_delivered ON p.delivered_by = u_delivered.user_id
       WHERE p.presentation_id = $1`,
      [presentationId]
    );
    
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error fetching presentation details:', error);
    return null;
  }
}

// Main function to send email
export async function sendEmail(to: string | string[], subject: string, html: string) {
  try {
    const recipients = Array.isArray(to) ? to : [to];

    const mailOptions = {
      from: process.env.EMAIL_FROM,
      to: recipients.join(', '),
      subject,
      html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// Specific notification functions
export async function notifyPresentationUploaded(presentationId: number) {
  try {
    const presentation = await getPresentationDetails(presentationId);
    if (!presentation) {
      console.error('Presentation not found for email notification');
      return;
    }

    // Get the uploader's info to exclude them from notifications
    const uploaderInfo = await query(
      'SELECT user_id, email, role FROM users WHERE user_id = $1',
      [presentation.source_uploaded_by]
    );

    const uploader = uploaderInfo.rows[0];
    if (!uploader) {
      console.error('Uploader info not found for email notification');
      return;
    }

    // Get salesperson's region and department info
    const salespersonInfo = await query(
      'SELECT department_id, region_id FROM users WHERE user_id = $1',
      [presentation.salesperson_id]
    );

    if (salespersonInfo.rows.length === 0) {
      console.error('Salesperson info not found for email notification');
      return;
    }

    const { department_id, region_id } = salespersonInfo.rows[0];

    // Get superadmin emails (all superadmins, excluding uploader)
    const superAdmins = await getUserEmailsByRole(['super_admin'], uploader.user_id);

    // Get region-specific admin and subadmin emails (excluding uploader)
    const regionSpecificUsers = await query(
      `SELECT email, username, role FROM users
       WHERE role IN ('admin', 'sub_admin')
       AND region_id = $1
       AND user_id != $2
       AND is_active = true`,
      [region_id, uploader.user_id]
    );

    // Combine all recipients
    const allRecipients = [...superAdmins, ...regionSpecificUsers.rows];

    if (allRecipients.length === 0) {
      console.log('No recipients found for presentation upload notification (excluding uploader)');
      return;
    }

    const template = emailTemplates.presentationUploaded({
      salespersonName: presentation.salesperson_name,
      fileName: presentation.source_file_name,
      expectedDeliveryDate: new Date(presentation.expected_delivery_date).toLocaleDateString(),
      endClient: presentation.end_client,
      notes: presentation.notes,
    });

    const emails = allRecipients.map(user => user.email);
    await sendEmail(emails, template.subject, template.html);

    // Log breakdown of recipients
    const roleBreakdown = allRecipients.reduce((acc, user) => {
      const displayRole = getRoleDisplayLabel(user.role);
      acc[displayRole] = (acc[displayRole] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    console.log(`Presentation upload notification sent to ${emails.length} users (region ${region_id}, excluding uploader ${getRoleDisplayLabel(uploader.role)}):`, roleBreakdown);
  } catch (error) {
    console.error('Error sending presentation upload notification:', error);
  }
}

export async function notifyStatusChanged(
  presentationId: number,
  oldStatus: string,
  newStatus: string,
  changedByUserId: number
) {
  try {
    // Skip email notifications for delivered_via_email status changes
    if (newStatus === 'delivered_via_email') {
      console.log('Skipping email notification for delivered_via_email status change');
      return;
    }

    const presentation = await getPresentationDetails(presentationId);
    if (!presentation) {
      console.error('Presentation not found for status change notification');
      return;
    }

    // Get the user who made the change
    const changedByResult = await query(
      'SELECT username FROM users WHERE user_id = $1',
      [changedByUserId]
    );
    const changedBy = changedByResult.rows[0]?.username || 'Unknown User';

    let recipients: string[] = [];

    // If super admin changed status, notify salesperson, admin, and sub-admin
    if (newStatus === 'completed' || newStatus === 'work_in_progress') {
      // Get salesperson email
      if (presentation.salesperson_email) {
        recipients.push(presentation.salesperson_email);
      }

      // Get admin and sub-admin emails
      const adminUsers = await getUserEmailsByRole(['admin', 'sub_admin']);
      recipients.push(...adminUsers.map(user => user.email));
    } else {
      // For other status changes, notify super admin
      const superAdmins = await getUserEmailsByRole(['super_admin']);
      recipients.push(...superAdmins.map(admin => admin.email));
    }

    if (recipients.length === 0) {
      console.log('No recipients found for status change notification');
      return;
    }

    const template = emailTemplates.statusChanged({
      presentationTitle: presentation.source_file_name,
      oldStatus,
      newStatus,
      changedBy,
      salespersonName: presentation.salesperson_name,
    });

    await sendEmail(recipients, template.subject, template.html);

    console.log(`Status change notification sent to ${recipients.length} users`);
  } catch (error) {
    console.error('Error sending status change notification:', error);
  }
}

export async function notifyCommentAdded(
  presentationId: number,
  commentText: string,
  fileType: string,
  commentByUserId: number,
  isChangeRequest: boolean = false
) {
  try {
    const presentation = await getPresentationDetails(presentationId);
    if (!presentation) {
      console.error('Presentation not found for comment notification');
      return;
    }

    // Get the user who made the comment
    const commentByResult = await query(
      'SELECT username, role FROM users WHERE user_id = $1',
      [commentByUserId]
    );
    const commentBy = commentByResult.rows[0];

    if (!commentBy) {
      console.error('Comment author not found');
      return;
    }

    // If this is a change request on delivered file by non-super admin, use special notification
    if (isChangeRequest && fileType === 'delivered' && commentBy.role !== 'super_admin') {
      await notifyChangesRequested(presentationId, commentText, commentByUserId);
      return;
    }

    let recipients: string[] = [];

    // If comment is by super admin, notify the specific salesperson and relevant admin/sub-admin
    if (commentBy.role === 'super_admin') {
      // Always notify the salesperson who created the presentation
      if (presentation.salesperson_email) {
        recipients.push(presentation.salesperson_email);
      }

      // Get the salesperson's department and region info to find relevant admin/sub-admin
      const salespersonInfo = await query(
        'SELECT department_id, region_id FROM users WHERE user_id = $1',
        [presentation.salesperson_id]
      );

      if (salespersonInfo.rows.length > 0) {
        const { department_id, region_id } = salespersonInfo.rows[0];

        // Get admin from the same region (not entire department)
        if (region_id) {
          const regionAdmins = await query(
            'SELECT email FROM users WHERE role = $1 AND region_id = $2 AND is_active = true',
            ['admin', region_id]
          );
          recipients.push(...regionAdmins.rows.map(admin => admin.email));
        }

        // Get sub-admin from the same region
        if (region_id) {
          const regionSubAdmins = await query(
            'SELECT email FROM users WHERE role = $1 AND region_id = $2 AND is_active = true',
            ['sub_admin', region_id]
          );
          recipients.push(...regionSubAdmins.rows.map(subAdmin => subAdmin.email));
        }
      }
    } else {
      // If comment is by salesperson/admin/sub-admin, notify super admin and the salesperson (if not the commenter)
      const superAdmins = await getUserEmailsByRole(['super_admin']);
      recipients.push(...superAdmins.map(admin => admin.email));

      // Also notify the salesperson who owns the presentation (if they're not the one commenting)
      if (presentation.salesperson_email && commentByUserId !== presentation.salesperson_id) {
        recipients.push(presentation.salesperson_email);
      }
    }

    if (recipients.length === 0) {
      console.log('No recipients found for comment notification');
      return;
    }

    const template = emailTemplates.commentAdded({
      presentationTitle: presentation.source_file_name,
      commentBy: commentBy.username,
      comment: commentText,
      fileType,
      salespersonName: presentation.salesperson_name,
    });

    await sendEmail(recipients, template.subject, template.html);

    console.log(`Comment notification sent to ${recipients.length} users`);
  } catch (error) {
    console.error('Error sending comment notification:', error);
  }
}

export async function notifyDeliveredFileUploaded(presentationId: number, uploadedByUserId: number) {
  try {
    const presentation = await getPresentationDetails(presentationId);
    if (!presentation) {
      console.error('Presentation not found for delivered file notification');
      return;
    }

    // Get the user who uploaded the file
    const uploadedByResult = await query(
      'SELECT username FROM users WHERE user_id = $1',
      [uploadedByUserId]
    );
    const uploadedBy = uploadedByResult.rows[0]?.username || 'Unknown User';

    let recipients: string[] = [];

    // Get salesperson email
    if (presentation.salesperson_email) {
      recipients.push(presentation.salesperson_email);
    }

    // Get admin and sub-admin emails
    const adminUsers = await getUserEmailsByRole(['admin', 'sub_admin']);
    recipients.push(...adminUsers.map(user => user.email));

    if (recipients.length === 0) {
      console.log('No recipients found for delivered file notification');
      return;
    }

    const template = emailTemplates.deliveredFileUploaded({
      presentationTitle: presentation.source_file_name,
      fileName: presentation.delivered_file_name || 'Unknown File',
      uploadedBy,
      salespersonName: presentation.salesperson_name,
      status: presentation.status,
      endClient: presentation.end_client,
    });

    await sendEmail(recipients, template.subject, template.html);

    console.log(`Delivered file notification sent to ${recipients.length} users`);
  } catch (error) {
    console.error('Error sending delivered file notification:', error);
  }
}

export async function notifyChangesRequested(
  presentationId: number,
  commentText: string,
  requestedByUserId: number
) {
  try {
    const presentation = await getPresentationDetails(presentationId);
    if (!presentation) {
      console.error('Presentation not found for changes requested notification');
      return;
    }

    // Get the user who requested changes
    const requestedByResult = await query(
      'SELECT username, role FROM users WHERE user_id = $1',
      [requestedByUserId]
    );
    const requestedBy = requestedByResult.rows[0];

    if (!requestedBy) {
      console.error('User who requested changes not found');
      return;
    }

    // Send ONLY to super admin (not to salesperson or other admins)
    const superAdmins = await getUserEmailsByRole(['super_admin']);

    if (superAdmins.length === 0) {
      console.log('No super admins found for changes requested notification');
      return;
    }

    const template = emailTemplates.changesRequested({
      presentationTitle: presentation.source_file_name,
      requestedBy: requestedBy.username,
      requestedByRole: requestedBy.role,
      comment: commentText,
      salespersonName: presentation.salesperson_name,
    });

    const emails = superAdmins.map(admin => admin.email);
    await sendEmail(emails, template.subject, template.html);

    console.log(`Changes requested notification sent to ${emails.length} super admins ONLY`);
  } catch (error) {
    console.error('Error sending changes requested notification:', error);
  }
}
