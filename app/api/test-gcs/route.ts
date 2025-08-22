import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { testGCSConnection, uploadFileToGCS, getSignedUrl } from "@/lib/cloudStorage";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log("[TEST-GCS] Testing Google Cloud Storage connection...");

    // Test basic connection
    const isConnected = await testGCSConnection();
    
    if (!isConnected) {
      return NextResponse.json({ 
        success: false, 
        error: "Failed to connect to Google Cloud Storage" 
      }, { status: 500 });
    }

    // Test file upload with a small test file
    const testContent = Buffer.from("This is a test file for GCS connection", "utf-8");
    const testFileName = `test-${Date.now()}.txt`;
    
    try {
      const uploadedPath = await uploadFileToGCS(testContent, testFileName, 'original');
      console.log(`[TEST-GCS] Test file uploaded: ${uploadedPath}`);

      // Test signed URL generation
      const signedUrl = await getSignedUrl(uploadedPath, 5); // 5 minutes
      console.log(`[TEST-GCS] Signed URL generated successfully`);

      return NextResponse.json({
        success: true,
        message: "Google Cloud Storage connection successful",
        testFile: {
          path: uploadedPath,
          signedUrl: signedUrl.substring(0, 100) + "...", // Truncate for security
        },
        timestamp: new Date().toISOString()
      });

    } catch (uploadError) {
      console.error("[TEST-GCS] Upload test failed:", uploadError);
      return NextResponse.json({
        success: false,
        error: "GCS connection successful but upload test failed",
        details: uploadError instanceof Error ? uploadError.message : String(uploadError)
      }, { status: 500 });
    }

  } catch (error) {
    console.error("[TEST-GCS] Error testing GCS:", error);
    return NextResponse.json({
      success: false,
      error: "Failed to test Google Cloud Storage",
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
