import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import db from "@/lib/db";
import { uploadFileToGCS } from "@/lib/cloudStorage";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const audioFile = formData.get("audio") as Blob;
    const presentationId = formData.get("presentationId") as string;

    if (!audioFile || !presentationId) {
      return NextResponse.json(
        { error: "Audio file and presentation ID are required" },
        { status: 400 }
      );
    }

    // Verify the presentation belongs to the user or the user has permission based on role
    let presentation;
    
    if (session.user.role === "salesperson") {
      // For salespersons - check if they own the presentation
      presentation = await db.query(
        "SELECT * FROM presentations WHERE presentation_id = $1 AND salesperson_id = $2",
        [presentationId, session.user.id]
      );
    } else if (session.user.role === "sub_admin") {
      // Sub-admins can access presentations from their region
      presentation = await db.query(
        `SELECT p.* FROM presentations p
         JOIN users u ON p.salesperson_id = u.user_id
         WHERE p.presentation_id = $1 AND u.region_id = $2`,
        [presentationId, session.user.region_id]
      );
    } else if (session.user.role === "admin" || session.user.role === "super_admin") {
      // Admins can access presentations from their department or all if super admin
      const query = session.user.role === "admin"
        ? `SELECT p.* FROM presentations p
           JOIN users u ON p.salesperson_id = u.user_id
           WHERE p.presentation_id = $1 AND u.department_id = $2`
        : "SELECT * FROM presentations WHERE presentation_id = $1";
      
      const params = session.user.role === "admin"
        ? [presentationId, session.user.department_id]
        : [presentationId];
      
      presentation = await db.query(query, params);
    } else {
      // Default case to ensure presentation is always defined
      // This handles any unexpected role value
      presentation = { rows: [] };
      console.error("Unexpected user role:", session.user.role);
    }

    if (presentation.rows.length === 0) {
      return NextResponse.json(
        { error: "Presentation not found or unauthorized" },
        { status: 404 }
      );
    }

    // Upload voice note to Google Cloud Storage
    const fileName = `voice_note_${presentationId}_${Date.now()}.mp3`;

    // Convert Blob to Buffer and upload to GCS
    const buffer = Buffer.from(await audioFile.arrayBuffer());
    const gcsFilePath = await uploadFileToGCS(buffer, fileName, 'voice-notes');
    console.log(`Voice note uploaded to GCS: ${gcsFilePath}`);

    // Update the presentation with the voice note path
    await db.query(
      "UPDATE presentations SET voice_note_path = $1 WHERE presentation_id = $2",
      [gcsFilePath, presentationId]
    );

    // Log the action in audit_log with file_type
    await db.query(
      `INSERT INTO audit_log (user_id, action, presentation_id, file_type)
       VALUES ($1, $2, $3, $4)`,
      [session.user.user_id, "added_voice_note", presentationId, "source"]
    );

    return NextResponse.json({
      success: true,
      voiceNotePath: gcsFilePath,
    });
  } catch (error) {
    console.error("Error uploading voice note:", error);
    return NextResponse.json(
      { error: "Failed to upload voice note" },
      { status: 500 }
    );
  }
} 