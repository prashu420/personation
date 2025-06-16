import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { writeFile } from "fs/promises";
import { join } from "path";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const presentation = formData.get("presentation") as File;
    const voiceNote = formData.get("voiceNote") as File | null;
    const expectedDeliveryDate = formData.get("expectedDeliveryDate") as string;

    if (!presentation || !expectedDeliveryDate) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Generate unique filenames
    const presentationExt = presentation.name.split(".").pop();
    const presentationFileName = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(7)}.${presentationExt}`;
    const presentationPath = `/uploads/original/${presentationFileName}`;

    let voiceNotePath = null;
    if (voiceNote) {
      const voiceNoteExt = voiceNote.name.split(".").pop();
      const voiceNoteFileName = `${Date.now()}-${Math.random()
        .toString(36)
        .substring(7)}.${voiceNoteExt}`;
      voiceNotePath = `/voice_notes/${voiceNoteFileName}`;
    }

    // Save files to disk
    const presentationBuffer = Buffer.from(await presentation.arrayBuffer());
    await writeFile(
      join(process.cwd(), "public", presentationPath),
      presentationBuffer
    );

    if (voiceNote) {
      const voiceNoteBuffer = Buffer.from(await voiceNote.arrayBuffer());
      await writeFile(
        join(process.cwd(), "public", voiceNotePath!),
        voiceNoteBuffer
      );
    }

    // Save to database
    await query(
      `INSERT INTO presentations (
        salesperson_id,
        file_name,
        file_path,
        expected_delivery_date,
        voice_note_path,
        upload_date,
        uploaded_by,
        type,
        status
      ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, 'original', 'pending admin approval')`,
      [
        session.user.id,
        presentation.name,
        presentationPath,
        expectedDeliveryDate,
        voiceNotePath,
        session.user.id,
      ]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload presentation" },
      { status: 500 }
    );
  }
} 