import { Storage } from '@google-cloud/storage';
import path from 'path';

// Initialize Google Cloud Storage (only if environment variables are available)
let storage: Storage | null = null;
let bucket: any = null;
let bucketName: string | null = null;

function initializeGCS() {
  if (!storage && process.env.GOOGLE_CLOUD_PROJECT_ID && process.env.GOOGLE_CLOUD_STORAGE_BUCKET) {
    storage = new Storage({
      projectId: process.env.GOOGLE_CLOUD_PROJECT_ID,
      keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    });

    bucketName = process.env.GOOGLE_CLOUD_STORAGE_BUCKET;
    bucket = storage.bucket(bucketName);
  }
  return { storage, bucket, bucketName };
}

// Helper function to extract clean filename by removing timestamp prefix
export function getCleanFileName(storedFileName: string): string {
  // Remove timestamp prefix (format: 1234567890123-filename.ext)
  const match = storedFileName.match(/^\d+-(.+)$/);
  return match ? match[1] : storedFileName;
}

// Helper function to determine content type
function getContentType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.ppt':
      return 'application/vnd.ms-powerpoint';
    case '.pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    default:
      return 'application/octet-stream';
  }
}

// Upload file to Google Cloud Storage
export async function uploadFileToGCS(
  fileBuffer: Buffer,
  fileName: string,
  folder: 'original' | 'revised' | 'voice-notes'
): Promise<string> {
  try {
    const { bucket: gcsBucket, bucketName: gcsName } = initializeGCS();
    if (!gcsBucket || !gcsName) {
      throw new Error('Google Cloud Storage not properly configured');
    }

    const filePath = `${folder}/${fileName}`;
    const file = gcsBucket.file(filePath);
    
    console.log(`[GCS] Uploading file to: gs://${gcsName}/${filePath}`);
    
    await file.save(fileBuffer, {
      metadata: {
        contentType: getContentType(fileName),
        cacheControl: 'public, max-age=31536000', // 1 year cache
      },
      public: false, // Keep files private, use signed URLs
    });
    
    console.log(`[GCS] File uploaded successfully: ${filePath}`);
    
    // Return the GCS path (not public URL, we'll use signed URLs for access)
    return filePath;
  } catch (error) {
    console.error('[GCS] Error uploading file:', error);
    throw new Error(`Failed to upload file to Google Cloud Storage: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Generate signed URL for secure file access
export async function getSignedUrl(filePath: string, expirationMinutes: number = 15): Promise<string> {
  try {
    const { bucket: gcsBucket } = initializeGCS();
    if (!gcsBucket) {
      throw new Error('Google Cloud Storage not properly configured');
    }

    const file = gcsBucket.file(filePath);
    
    const [url] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + expirationMinutes * 60 * 1000,
    });
    
    console.log(`[GCS] Generated signed URL for: ${filePath}`);
    return url;
  } catch (error) {
    console.error('[GCS] Error generating signed URL:', error);
    throw new Error(`Failed to generate signed URL: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Delete file from Google Cloud Storage
export async function deleteFileFromGCS(filePath: string): Promise<void> {
  try {
    const { bucket: gcsBucket } = initializeGCS();
    if (!gcsBucket) {
      throw new Error('Google Cloud Storage not properly configured');
    }

    const file = gcsBucket.file(filePath);
    await file.delete();
    console.log(`[GCS] File deleted successfully: ${filePath}`);
  } catch (error) {
    console.error('[GCS] Error deleting file:', error);
    throw new Error(`Failed to delete file from Google Cloud Storage: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Delete multiple files from Google Cloud Storage
export async function deleteMultipleFilesFromGCS(filePaths: string[]): Promise<{
  successful: string[];
  failed: { path: string; error: string }[];
}> {
  const successful: string[] = [];
  const failed: { path: string; error: string }[] = [];

  console.log(`[GCS] Deleting ${filePaths.length} files from GCS`);

  for (const filePath of filePaths) {
    try {
      // Check if file exists before attempting deletion
      const exists = await fileExistsInGCS(filePath);
      if (exists) {
        await deleteFileFromGCS(filePath);
        successful.push(filePath);
      } else {
        console.log(`[GCS] File not found (may have been deleted already): ${filePath}`);
        successful.push(filePath); // Consider as successful since file is gone
      }
    } catch (error) {
      console.error(`[GCS] Failed to delete file ${filePath}:`, error);
      failed.push({
        path: filePath,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  console.log(`[GCS] Deletion complete - Successful: ${successful.length}, Failed: ${failed.length}`);
  return { successful, failed };
}

// Check if file exists in GCS
export async function fileExistsInGCS(filePath: string): Promise<boolean> {
  try {
    const { bucket: gcsBucket } = initializeGCS();
    if (!gcsBucket) {
      return false;
    }

    const file = gcsBucket.file(filePath);
    const [exists] = await file.exists();
    return exists;
  } catch (error) {
    console.error('[GCS] Error checking file existence:', error);
    return false;
  }
}

// Get file metadata
export async function getFileMetadata(filePath: string) {
  try {
    const { bucket: gcsBucket } = initializeGCS();
    if (!gcsBucket) {
      throw new Error('Google Cloud Storage not properly configured');
    }

    const file = gcsBucket.file(filePath);
    const [metadata] = await file.getMetadata();
    return metadata;
  } catch (error) {
    console.error('[GCS] Error getting file metadata:', error);
    throw new Error(`Failed to get file metadata: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Test GCS connection
export async function testGCSConnection(): Promise<boolean> {
  try {
    const { storage: gcsStorage, bucket: gcsBucket, bucketName: gcsName } = initializeGCS();
    if (!gcsStorage || !gcsBucket || !gcsName) {
      console.error('[GCS] Google Cloud Storage not properly configured');
      return false;
    }

    console.log(`[GCS] Testing connection to bucket: ${gcsName}`);
    console.log(`[GCS] Project ID: ${process.env.GOOGLE_CLOUD_PROJECT_ID}`);

    // First, let's list all buckets to see what's available
    const [buckets] = await gcsStorage.getBuckets();
    console.log('[GCS] Available buckets:');
    buckets.forEach(bucket => {
      console.log(`  - ${bucket.name}`);
    });

    // Now try to access our specific bucket
    const [exists] = await gcsBucket.exists();
    console.log(`[GCS] Bucket ${gcsName} exists: ${exists}`);

    if (!exists) {
      console.log(`[GCS] Creating bucket: ${gcsName}`);
      await gcsBucket.create();
      console.log(`[GCS] Bucket created successfully: ${gcsName}`);
    }

    await gcsBucket.getMetadata();
    console.log(`[GCS] Successfully connected to bucket: ${gcsName}`);
    return true;
  } catch (error) {
    console.error('[GCS] Failed to connect to bucket:', error);
    return false;
  }
}
