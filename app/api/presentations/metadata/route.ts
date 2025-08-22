import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      filePath,
      originalFileName,
      expectedDeliveryDate,
      notes,
      timezone,
      endClient,
      voiceNotePath = null
    } = await request.json();

    if (!filePath || !originalFileName || !expectedDeliveryDate || !timezone || !endClient) {
      return NextResponse.json({ 
        error: "Missing required fields: filePath, originalFileName, expectedDeliveryDate, timezone, endClient" 
      }, { status: 400 });
    }

    const currentUserId = session.user.id;
    const presentationStatus = "pending_admin_approval";

    console.log(`[METADATA] Saving presentation metadata for user ${currentUserId}`);
    console.log(`[METADATA] File: ${originalFileName} -> ${filePath}`);

    // Database insertion - same as existing logic
    const insertQuery = `
      INSERT INTO presentations (
          salesperson_id, 
          source_uploaded_by, 
          source_file_name, 
          source_file_path, 
          expected_delivery_date, 
          notes, 
          timezone, 
          end_client, 
          status,
          source_upload_date,
          voice_note_path
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), $10) RETURNING *;
    `;
    
    const values = [
      currentUserId,          // salesperson_id
      currentUserId,          // source_uploaded_by
      originalFileName,       // source_file_name
      filePath,              // source_file_path (GCS path)
      expectedDeliveryDate,
      notes,
      timezone,
      endClient,
      presentationStatus,
      voiceNotePath
    ];

    const result = await query(insertQuery, values);
    console.log('[METADATA] Presentation saved to DB with ID:', result.rows[0].presentation_id);

    // Send email notification (same as existing logic)
    try {
      const { notifyPresentationUploaded } = await import('@/lib/email');
      await notifyPresentationUploaded(result.rows[0].presentation_id);
    } catch (emailError) {
      console.error('Error sending email notification:', emailError);
      // Don't fail the metadata save if email fails
    }

    return NextResponse.json({
      message: 'Presentation metadata saved successfully',
      data: {
        id: result.rows[0].presentation_id,
        savedTimezone: timezone,
        savedEndClient: endClient
      }
    }, { status: 201 });

  } catch (error) {
    console.error('Error saving presentation metadata:', error);
    return NextResponse.json({ 
      error: 'Failed to save presentation metadata',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
