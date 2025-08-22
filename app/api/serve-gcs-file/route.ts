import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSignedUrl, getCleanFileName } from "@/lib/cloudStorage";
import { query } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const filePath = url.searchParams.get('filePath');
    const presentationId = url.searchParams.get('presentationId');

    console.log(`[SERVE-GCS] Request for filePath: ${filePath}, presentationId: ${presentationId}`);

    if (!filePath && !presentationId) {
      return NextResponse.json({ error: 'File path or presentation ID is required' }, { status: 400 });
    }

    let gcsFilePath = filePath;

    // If presentationId is provided, get the file path from database
    if (presentationId && !filePath) {
      const result = await query(
        `SELECT source_file_path, delivered_file_path, voice_note_path 
         FROM presentations 
         WHERE presentation_id = $1`,
        [presentationId]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Presentation not found' }, { status: 404 });
      }

      const presentation = result.rows[0];
      // Default to source file if no specific file type requested
      gcsFilePath = presentation.source_file_path || presentation.delivered_file_path || presentation.voice_note_path;
    }

    if (!gcsFilePath) {
      return NextResponse.json({ error: 'File path not found' }, { status: 404 });
    }

    console.log(`[SERVE-GCS] Generating signed URL for: ${gcsFilePath}`);

    // Generate signed URL for secure access
    const signedUrl = await getSignedUrl(gcsFilePath, 15); // 15 minutes expiration

    console.log(`[SERVE-GCS] Redirecting to signed URL with clean filename`);

    // Extract clean filename from the path
    const fileName = gcsFilePath.split('/').pop() || 'download';
    const cleanFileName = getCleanFileName(fileName);

    // Create a URL with response-content-disposition parameter for clean filename
    const urlWithFilename = new URL(signedUrl);
    urlWithFilename.searchParams.set('response-content-disposition', `attachment; filename="${cleanFileName}"`);

    // Redirect to the signed URL with clean filename
    return NextResponse.redirect(urlWithFilename.toString());

  } catch (error) {
    console.error('[SERVE-GCS] Error serving file:', error);
    return NextResponse.json({ error: 'Failed to serve file' }, { status: 500 });
  }
}

// Alternative endpoint for direct file access with proper headers
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { filePath, presentationId, fileType } = await request.json();

    console.log(`[SERVE-GCS-POST] Request for filePath: ${filePath}, presentationId: ${presentationId}, fileType: ${fileType}`);

    let gcsFilePath = filePath;

    // If presentationId is provided, get the specific file path from database
    if (presentationId && !filePath) {
      const result = await query(
        `SELECT source_file_path, delivered_file_path, voice_note_path 
         FROM presentations 
         WHERE presentation_id = $1`,
        [presentationId]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Presentation not found' }, { status: 404 });
      }

      const presentation = result.rows[0];
      
      // Select specific file based on fileType
      switch (fileType) {
        case 'source':
          gcsFilePath = presentation.source_file_path;
          break;
        case 'delivered':
          gcsFilePath = presentation.delivered_file_path;
          break;
        case 'voice':
          gcsFilePath = presentation.voice_note_path;
          break;
        default:
          gcsFilePath = presentation.source_file_path || presentation.delivered_file_path;
      }
    }

    if (!gcsFilePath) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    console.log(`[SERVE-GCS-POST] Generating signed URL for: ${gcsFilePath}`);

    // Generate signed URL for secure access
    const signedUrl = await getSignedUrl(gcsFilePath, 15); // 15 minutes expiration

    // Return the signed URL as JSON
    return NextResponse.json({ 
      success: true, 
      signedUrl,
      expiresIn: 15 * 60 * 1000 // 15 minutes in milliseconds
    });

  } catch (error) {
    console.error('[SERVE-GCS-POST] Error serving file:', error);
    return NextResponse.json({ error: 'Failed to serve file' }, { status: 500 });
  }
}
