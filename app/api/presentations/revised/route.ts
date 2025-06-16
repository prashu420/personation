import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";
import { writeFile, mkdir, stat } from "fs/promises";
import { join } from "path";
import { existsSync } from "fs";

// Helper function to ensure directories exist
async function ensureDirectoriesExist() {
  const revisedPath = join(process.cwd(), "public", "uploads", "revised");
  if (!existsSync(revisedPath)) {
    console.log(`Creating directory: ${revisedPath}`);
    await mkdir(revisedPath, { recursive: true });
  }
}

// Helper function to ensure consistent path handling
function getRelativePath(fileName: string) {
  return `uploads/revised/${fileName}`;
}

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

    // Ensure directories exist
    await ensureDirectoriesExist();
    console.log("Directory existence verified");

    // Create file path for revised presentation
    const presentationFileName = `${Date.now()}-${file.name}`;
    const presentationRelativePath = getRelativePath(presentationFileName);
    const presentationFullPath = join(process.cwd(), "public", presentationRelativePath);
    
    console.log(`Saving revised presentation to: ${presentationFullPath}`);
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    await writeFile(presentationFullPath, fileBuffer);
    
    // Verify file was saved
    try {
      const fileStats = await stat(presentationFullPath);
      console.log(`File saved successfully. Size on disk: ${fileStats.size} bytes`);
    } catch (error) {
      console.error(`Error verifying file save: ${error}`);
      return NextResponse.json(
        { error: "Failed to save file to disk" },
        { status: 500 }
      );
    }

    // Get current presentation status to determine new status
    const statusResult = await query(
      `SELECT status FROM presentations WHERE presentation_id = $1`,
      [originalPresentationId]
    );
    
    const currentStatus = statusResult.rows[0]?.status;
    console.log(`Current presentation status: ${currentStatus}`);
    
    // Update the presentation with delivered file info
    // If this is a reupload for changes_requested, keep track of it
    console.log(`Updating presentation with delivered file path: ${presentationRelativePath}`);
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
        presentationRelativePath,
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