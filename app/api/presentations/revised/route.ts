import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";
import { writeFile } from "fs/promises";
import { join } from "path";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const originalPresentationId = formData.get("originalPresentationId") as string;

    if (!file || !originalPresentationId) {
      return NextResponse.json(
        { error: "File and original presentation ID are required" },
        { status: 400 }
      );
    }

    // Get original presentation details
    const originalPresentation = await query(
      `SELECT salesperson_id, file_name FROM presentations WHERE presentation_id = $1`,
      [originalPresentationId]
    );

    if (originalPresentation.rows.length === 0) {
      return NextResponse.json(
        { error: "Original presentation not found" },
        { status: 404 }
      );
    }

    // Create file path for revised presentation
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const fileName = file.name;
    const filePath = `/uploads/revised/${Date.now()}_${fileName}`;
    const fullPath = join(process.cwd(), "public", filePath);

    // Save file to disk
    await writeFile(fullPath, fileBuffer);

    // Insert revised presentation into database
    const result = await query(
      `INSERT INTO presentations (
        salesperson_id,
        file_name,
        file_path,
        expected_delivery_date,
        uploaded_by,
        type,
        original_presentation_id
      ) VALUES ($1, $2, $3, NOW(), $4, 'revised', $5)
      RETURNING presentation_id`,
      [
        originalPresentation.rows[0].salesperson_id,
        fileName,
        filePath,
        session.user.user_id,
        originalPresentationId
      ]
    );

    return NextResponse.json({
      message: "Revised presentation uploaded successfully",
      presentationId: result.rows[0].presentation_id
    });
  } catch (error) {
    console.error("Error uploading revised presentation:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
} 