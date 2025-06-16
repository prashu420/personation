import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import { join } from 'path';
import { stat, readdir } from 'fs/promises';
import { existsSync } from 'fs';

export const dynamic = 'force-dynamic';

// Helper function to recursively list files
async function listFiles(dir: string): Promise<string[]> {
  const files = await readdir(dir, { withFileTypes: true });
  const result: string[] = [];

  for (const file of files) {
    const fullPath = join(dir, file.name);
    if (file.isDirectory()) {
      const subFiles = await listFiles(fullPath);
      result.push(...subFiles);
    } else {
      const stats = await stat(fullPath);
      result.push(`${fullPath} (${Math.round(stats.size / 1024)} KB)`);
    }
  }

  return result;
}

export async function GET() {
  try {
    console.log('[CHECK-FILES] Checking files in public directory');
    
    const publicDir = join(process.cwd(), 'public');
    console.log(`[CHECK-FILES] Public directory path: ${publicDir}`);
    
    // Check if public directory exists
    if (!existsSync(publicDir)) {
      console.error(`[CHECK-FILES] Public directory does not exist: ${publicDir}`);
      return NextResponse.json({
        error: 'Public directory does not exist',
        cwd: process.cwd()
      }, { status: 404 });
    }
    
    // Check upload directories
    const uploadsDirs = [
      join(publicDir, 'uploads', 'original'),
      join(publicDir, 'uploads', 'revised'),
      join(publicDir, 'voice_notes')
    ];
    
    const dirStatus: Record<string, string | number> = {};
    for (const dir of uploadsDirs) {
      if (existsSync(dir)) {
        dirStatus[dir] = 'exists';
        try {
          const files = await readdir(dir);
          dirStatus[`${dir}_files`] = files.length;
        } catch (error) {
          const err = error as Error;
          dirStatus[`${dir}_error`] = err.message;
        }
      } else {
        dirStatus[dir] = 'does not exist';
      }
    }
    
    // List all files in public directory
    let allFiles: string[] = [];
    try {
      allFiles = await listFiles(publicDir);
    } catch (error) {
      const err = error as Error;
      console.error(`[CHECK-FILES] Error listing files: ${err.message}`);
    }
    
    return NextResponse.json({
      cwd: process.cwd(),
      publicDir,
      dirStatus,
      allFiles
    });
  } catch (error) {
    const err = error as Error;
    console.error('[CHECK-FILES] Error checking files:', err);
    return NextResponse.json({ 
      error: 'Failed to check files',
      message: err.message
    }, { status: 500 });
  }
} 