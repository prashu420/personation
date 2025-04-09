import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { query } from "@/lib/db";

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

    // Create uploads directory if it doesn't exist
    const uploadDir = join(process.cwd(), "public", "uploads", "revised");
    await mkdir(uploadDir, { recursive: true });

    // Save the file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const fileName = `${Date.now()}-${file.name}`;
    const filePath = join(uploadDir, fileName);
    await writeFile(filePath, buffer);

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
        `/uploads/revised/${fileName}`,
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

    return NextResponse.json({
      success: true,
      presentationId: result.rows[0].presentation_id,
      filePath: `/uploads/revised/${fileName}`,
    });
  } catch (error) {
    console.error("Error uploading revised presentation:", error);
    return NextResponse.json(
      { error: "Failed to upload revised presentation" },
      { status: 500 }
    );
  }
} 