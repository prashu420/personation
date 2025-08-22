import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { uploadFileToGCS } from "@/lib/cloudStorage";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user ID from database using email
    const userResult = await query(
      "SELECT user_id FROM users WHERE email = $1",
      [session.user.email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const userId = userResult.rows[0].user_id;

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const originalPresentationId = formData.get("originalPresentationId") as string;

    if (!file || !originalPresentationId) {
      return NextResponse.json(
        { error: "File and original presentation ID are required" },
        { status: 400 }
      );
    }

    // Verify the original presentation exists and get the salesperson_id
    const originalResult = await query(
      "SELECT salesperson_id FROM presentations WHERE presentation_id = $1",
      [originalPresentationId]
    );

    if (originalResult.rows.length === 0) {
      return NextResponse.json(
        { error: "Original presentation not found" },
        { status: 404 }
      );
    }

    const salespersonId = originalResult.rows[0].salesperson_id;

    // Upload file to Google Cloud Storage
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const fileName = `${Date.now()}-${file.name}`;

    // Upload to GCS instead of local filesystem
    const gcsFilePath = await uploadFileToGCS(buffer, fileName, 'revised');
    console.log(`Revised file uploaded to GCS: ${gcsFilePath}`);

    // Insert into database
    const result = await query(
      `INSERT INTO presentations (
        salesperson_id, file_name, file_path, expected_delivery_date,
        voice_note_path, uploaded_by, type, original_presentation_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING presentation_id`,
      [
        salespersonId, // salesperson_id from original presentation
        file.name,
        gcsFilePath, // GCS path instead of local path
        new Date().toISOString().split('T')[0], // current date as expected delivery
        null, // no voice note for revised presentations
        userId, // uploaded_by (super admin)
        "revised",
        originalPresentationId,
      ]
    );

    // Log the action in audit_log
    await query(
      `INSERT INTO audit_log (user_id, action, presentation_id)
       VALUES ($1, $2, $3)`,
      [userId, "revised", result.rows[0].presentation_id]
    );

    // Send email notification for revised file upload
    try {
      const { notifyDeliveredFileUploaded } = await import('@/lib/email');
      await notifyDeliveredFileUploaded(result.rows[0].presentation_id, userId);
    } catch (emailError) {
      console.error('Error sending revised file email notification:', emailError);
      // Don't fail the upload if email fails
    }

    return NextResponse.json({
      success: true,
      presentationId: result.rows[0].presentation_id,
      filePath: gcsFilePath,
    });
  } catch (error) {
    console.error("Error uploading revised presentation:", error);
    return NextResponse.json(
      { error: "Failed to upload revised presentation" },
      { status: 500 }
    );
  }
} 