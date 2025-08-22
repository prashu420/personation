import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSignedUrl, getCleanFileName } from "@/lib/cloudStorage";

export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Reconstruct the full GCS path from the URL segments
    const gcsFilePath = params.path.join('/');
    
    console.log(`[FILE-SERVE] Request for GCS path: ${gcsFilePath}`);

    if (!gcsFilePath) {
      return NextResponse.json({ error: 'File path is required' }, { status: 400 });
    }

    try {
      // Generate signed URL for secure access (15 minutes expiration)
      const signedUrl = await getSignedUrl(gcsFilePath, 15);

      console.log(`[FILE-SERVE] Generated signed URL for: ${gcsFilePath}`);

      // Extract clean filename from the path
      const fileName = gcsFilePath.split('/').pop() || 'download';
      const cleanFileName = getCleanFileName(fileName);

      // Create a URL with response-content-disposition parameter for clean filename
      const urlWithFilename = new URL(signedUrl);
      urlWithFilename.searchParams.set('response-content-disposition', `attachment; filename="${cleanFileName}"`);

      // Redirect to the signed URL with clean filename
      return NextResponse.redirect(urlWithFilename.toString());

    } catch (error) {
      console.error(`[FILE-SERVE] Error generating signed URL for ${gcsFilePath}:`, error);
      return NextResponse.json({ 
        error: 'File not found or access denied',
        path: gcsFilePath 
      }, { status: 404 });
    }

  } catch (error) {
    console.error('[FILE-SERVE] Error serving file:', error);
    return NextResponse.json({ error: 'Failed to serve file' }, { status: 500 });
  }
}
