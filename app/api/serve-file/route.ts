import { NextRequest, NextResponse } from 'next/server';
import { promises as fs, createReadStream, existsSync } from 'fs';
import { join } from 'path';
import { stat } from 'fs/promises';
import path from 'path';

// Helper function to extract clean filename by removing timestamp prefix
const getCleanFileName = (storedFileName: string): string => {
  // Remove timestamp prefix (format: 1234567890123-filename.ext)
  const match = storedFileName.match(/^\d+-(.+)$/);
  return match ? match[1] : storedFileName;
};

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    // Get file path from query parameter or URL path
    const url = new URL(request.url);
    const pathname = url.pathname;
    
    console.log(`[SERVE-FILE] Request URL: ${request.url}`);
    console.log(`[SERVE-FILE] Pathname: ${pathname}`);
    
    let filePath = url.searchParams.get('filePath');
    
    if (!filePath) {
      // Try to extract from pathname if not in query params
      if (pathname.includes('/uploads/') || pathname.includes('/voice_notes/')) {
        filePath = pathname;
        console.log(`[SERVE-FILE] Extracted filePath from pathname: ${filePath}`);
      } else {
        console.error(`[SERVE-FILE] No file path provided in request and couldn't extract from pathname`);
        return NextResponse.json({ error: 'File path is required' }, { status: 400 });
      }
    }
    
    console.log(`[SERVE-FILE] Attempting to serve file: ${filePath}`);
    
    // Remove leading slash if present and any /api/serve-file prefix
    let normalizedPath = filePath.startsWith('/') ? filePath.slice(1) : filePath;
    normalizedPath = normalizedPath.replace(/^api\/serve-file\/?/, '');
    
    // Remove query parameters if present
    if (normalizedPath.includes('?')) {
      normalizedPath = normalizedPath.split('?')[0];
    }
    
    // List all files in the public directory for debugging
    try {
      const publicDir = join(process.cwd(), 'public');
      const uploadsDirsToCheck = [
        join(publicDir, 'uploads', 'original'),
        join(publicDir, 'uploads', 'revised'),
        join(publicDir, 'voice_notes')
      ];
      
      for (const dir of uploadsDirsToCheck) {
        if (existsSync(dir)) {
          const files = await fs.readdir(dir);
          console.log(`[SERVE-FILE] Files in ${dir}:`, files);
        } else {
          console.log(`[SERVE-FILE] Directory does not exist: ${dir}`);
        }
      }
    } catch (error) {
      console.error(`[SERVE-FILE] Error listing directories:`, error);
    }
    
    // Convert to absolute path in the public directory
    const fullPath = join(process.cwd(), 'public', normalizedPath);
    console.log(`[SERVE-FILE] Full path: ${fullPath}`);
    
    // Check if directory exists
    const dir = path.dirname(fullPath);
    console.log(`[SERVE-FILE] Directory: ${dir}`);
    
    if (!existsSync(dir)) {
      console.error(`[SERVE-FILE] Directory does not exist: ${dir}`);
      // Try to list what's in public directory
      try {
        const publicDir = join(process.cwd(), 'public');
        const files = await fs.readdir(publicDir);
        console.log(`[SERVE-FILE] Contents of public directory:`, files);
      } catch (error) {
        console.error(`[SERVE-FILE] Error reading public directory:`, error);
      }
      
      // Try to create the directory if it doesn't exist
      try {
        await fs.mkdir(dir, { recursive: true });
        console.log(`[SERVE-FILE] Created directory: ${dir}`);
      } catch (error) {
        console.error(`[SERVE-FILE] Error creating directory: ${error}`);
      }
    }

    // Check if file exists
    if (!existsSync(fullPath)) {
      console.error(`[SERVE-FILE] File does not exist: ${fullPath}`);
      
      // Try to find the file with a similar name
      try {
        const dirContents = await fs.readdir(path.dirname(fullPath));
        const requestedFileName = path.basename(fullPath);
        console.log(`[SERVE-FILE] Requested file name: ${requestedFileName}`);
        console.log(`[SERVE-FILE] Available files in directory:`, dirContents);
        
        // Extract timestamp from filename - handle both dash and underscore separators
        const timestamp = requestedFileName.includes('-') 
          ? requestedFileName.split('-')[0] 
          : requestedFileName.split('_')[0];
        
        console.log(`[SERVE-FILE] Looking for files with timestamp: ${timestamp}`);
        
        const similarFiles = dirContents.filter(filename => 
          filename.startsWith(timestamp + '-') || filename.startsWith(timestamp + '_')
        );
        console.log(`[SERVE-FILE] Similar files:`, similarFiles);
        
        if (similarFiles.length > 0) {
          const alternativeFile = join(path.dirname(fullPath), similarFiles[0]);
          console.log(`[SERVE-FILE] Using alternative file: ${alternativeFile}`);
          const fileBuffer = await fs.readFile(alternativeFile);
          
          // Determine content type based on file extension
          const fileExt = path.extname(alternativeFile).toLowerCase();
          let contentType = 'application/octet-stream'; // Default
          
          if (fileExt === '.pdf') {
            contentType = 'application/pdf';
          } else if (fileExt === '.mp3') {
            contentType = 'audio/mpeg';
          } else if (fileExt === '.ppt') {
            contentType = 'application/vnd.ms-powerpoint';
          } else if (fileExt === '.pptx') {
            contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
          }
          
          return new NextResponse(fileBuffer, {
            headers: {
              'Content-Type': contentType,
              'Content-Disposition': `inline; filename="${getCleanFileName(path.basename(alternativeFile))}"`,
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              'Content-Length': fileBuffer.length.toString(),
              'Accept-Ranges': 'bytes',
            },
          });
        }
      } catch (error) {
        console.error(`[SERVE-FILE] Error finding similar files: ${error}`);
      }
      
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    
    // Get file stats
    try {
      const stats = await stat(fullPath);
      console.log(`[SERVE-FILE] File stats: size=${stats.size}, isFile=${stats.isFile()}`);
      
      if (!stats.isFile()) {
        console.error('[SERVE-FILE] Not a file');
        return NextResponse.json({ error: 'Not a file' }, { status: 404 });
      }
    } catch (error) {
      console.error(`[SERVE-FILE] Error getting file stats: ${error}`);
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    
    // Read file
    console.log(`[SERVE-FILE] Reading file...`);
    const fileBuffer = await fs.readFile(fullPath);
    console.log(`[SERVE-FILE] File read successfully, size: ${fileBuffer.length} bytes`);
    
    // Get the filename from the path
    const filename = path.basename(fullPath);
    
    // Determine content type based on file extension
    const fileExt = path.extname(fullPath).toLowerCase();
    let contentType = 'application/octet-stream'; // Default
    
    if (fileExt === '.pdf') {
      contentType = 'application/pdf';
    } else if (fileExt === '.mp3') {
      contentType = 'audio/mpeg';
    } else if (fileExt === '.ppt') {
      contentType = 'application/vnd.ms-powerpoint';
    } else if (fileExt === '.pptx') {
      contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    }
    
    console.log(`[SERVE-FILE] Serving file with content type: ${contentType}`);
    
    // Create response with appropriate headers
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${getCleanFileName(filename)}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Content-Length': fileBuffer.length.toString(),
        'Accept-Ranges': 'bytes',
      },
    });
  } catch (error) {
    console.error('[SERVE-FILE] Error serving file:', error);
    return NextResponse.json({ error: 'Failed to serve file' }, { status: 500 });
  }
} 