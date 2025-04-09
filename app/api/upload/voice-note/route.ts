import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { writeFile } from "fs/promises";
import { join } from "path";
import db from "@/lib/db";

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

    // Verify the presentation belongs to the user
    const presentation = await db.query(
      "SELECT * FROM presentations WHERE presentation_id = $1 AND user_id = $2",
      [presentationId, session.user.id]
    );

    if (presentation.rows.length === 0) {
      return NextResponse.json(
        { error: "Presentation not found or unauthorized" },
        { status: 404 }
      );
    }

    // Create voice notes directory if it doesn't exist
    const uploadDir = join(process.cwd(), "public", "voice-notes");
    const fileName = `voice_note_${presentationId}_${Date.now()}.mp3`;
    const filePath = join(uploadDir, fileName);

    // Convert Blob to Buffer and save to file
    const buffer = Buffer.from(await audioFile.arrayBuffer());
    await writeFile(filePath, buffer);

    // Update the presentation with the voice note path
    await db.query(
      "UPDATE presentations SET voice_note_path = $1 WHERE presentation_id = $2",
      [`/voice-notes/${fileName}`, presentationId]
    );

    return NextResponse.json({
      success: true,
      voiceNotePath: `/voice-notes/${fileName}`,
    });
  } catch (error) {
    console.error("Error uploading voice note:", error);
    return NextResponse.json(
      { error: "Failed to upload voice note" },
      { status: 500 }
    );
  }
} 