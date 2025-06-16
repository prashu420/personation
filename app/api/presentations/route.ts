import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Pool } from "pg";
import { join } from "path";
import { writeFile, mkdir } from "fs/promises";
import { query } from "@/lib/db";
import { stat } from 'fs/promises';
import { existsSync } from 'fs';

// Create a new pool instance
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const salespersonId = url.searchParams.get('salespersonId');

    let sql = ``;

    // Add role-based filtering
    switch (session.user.role) {
      case "salesperson":
        sql = `
          SELECT 
            p.presentation_id,
            p.source_file_name,
            p.source_file_path,
            p.source_upload_date,
            p.delivered_file_name,
            p.delivered_file_path,
            p.delivered_upload_date,
            p.expected_delivery_date,
            p.timezone, -- Added timezone
            p.end_client, -- Added end_client
            p.voice_note_path,
            p.status,
            p.notes,
            p.salesperson_id,
            source_u.user_id as source_user_id,
            source_u.username as source_username,
            delivered_u.user_id as delivered_user_id,
            delivered_u.username as delivered_username,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          JOIN users source_u ON p.source_uploaded_by = source_u.user_id
          LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          WHERE p.salesperson_id = $1
          ORDER BY p.source_upload_date DESC
        `;
        break;
      case "sub_admin":
        sql = `
          SELECT 
            p.presentation_id,
            p.source_file_name,
            p.source_file_path,
            p.source_upload_date,
            p.delivered_file_name,
            p.delivered_file_path,
            p.delivered_upload_date,
            p.expected_delivery_date,
            p.timezone, -- Added timezone
            p.end_client, -- Added end_client
            p.voice_note_path,
            p.status,
            p.notes,
            p.salesperson_id,
            source_u.user_id as source_user_id,
            source_u.username as source_username,
            delivered_u.user_id as delivered_user_id,
            delivered_u.username as delivered_username,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          JOIN users source_u ON p.source_uploaded_by = source_u.user_id
          LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
          JOIN departments d ON u.department_id = d.department_id
          JOIN regions r ON u.region_id = r.region_id
          WHERE u.department_id = $1 
          AND u.region_id = $2
          AND u.role = 'salesperson'
          AND u.is_active = true
          ${salespersonId ? 'AND p.salesperson_id = $3' : ''}
          ORDER BY u.username ASC, p.source_upload_date DESC
        `;
        break;
      case "admin":
        sql = `
          WITH latest_presentations AS (
            SELECT DISTINCT ON (p.presentation_id) 
              p.*
            FROM presentations p
            JOIN users u ON p.salesperson_id = u.user_id
            WHERE u.department_id = $1
            ORDER BY p.presentation_id, COALESCE(p.delivered_upload_date, p.source_upload_date) DESC NULLS LAST
          )
          SELECT 
            p.presentation_id,
            p.source_file_name,
            p.source_file_path,
            p.source_upload_date,
            p.delivered_file_name,
            p.delivered_file_path,
            p.delivered_upload_date,
            p.expected_delivery_date,
            p.timezone, -- Added timezone
            p.end_client, -- Added end_client
            p.voice_note_path,
            p.status,
            p.notes,
            p.salesperson_id,
            source_u.user_id as source_user_id,
            source_u.username as source_username,
            delivered_u.user_id as delivered_user_id,
            delivered_u.username as delivered_username,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM latest_presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          JOIN users source_u ON p.source_uploaded_by = source_u.user_id
          LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          ORDER BY 
            u.username ASC,
            p.source_upload_date DESC
        `;
        break;
      default: // super_admin
        sql = `
          SELECT 
            p.presentation_id,
            p.source_file_name,
            p.source_file_path,
            p.source_upload_date,
            p.delivered_file_name,
            p.delivered_file_path,
            p.delivered_upload_date,
            p.expected_delivery_date,
            p.timezone, -- Added timezone
            p.end_client, -- Added end_client
            p.voice_note_path,
            p.status,
            p.notes,
            p.salesperson_id,
            source_u.user_id as source_user_id,
            source_u.username as source_username,
            delivered_u.user_id as delivered_user_id,
            delivered_u.username as delivered_username,
            u.username,
            u.email,
            d.department_name,
            r.region_name
          FROM presentations p
          JOIN users u ON p.salesperson_id = u.user_id
          JOIN users source_u ON p.source_uploaded_by = source_u.user_id
          LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
          LEFT JOIN departments d ON u.department_id = d.department_id
          LEFT JOIN regions r ON u.region_id = r.region_id
          ${salespersonId ? 'WHERE p.salesperson_id = $1' : ''}
          ORDER BY u.username ASC, p.source_upload_date DESC
        `;
    }

    const params = [];
    if (session.user.role === "salesperson") {
      params.push(session.user.id);
    } else if (session.user.role === "sub_admin") {
      if (!session.user.department_id || !session.user.region_id) {
        return NextResponse.json(
          { error: "Sub-admin must be assigned to both a department and region" },
          { status: 400 }
        );
      }
      params.push(session.user.department_id, session.user.region_id);
      if (salespersonId) {
        params.push(parseInt(salespersonId));
      }
    } else if (session.user.role === "admin") {
      if (!session.user.department_id) {
        return NextResponse.json(
          { error: "Admin must be assigned to a department" },
          { status: 400 }
        );
      }
      params.push(session.user.department_id);
    }

    console.log("Executing query with role:", session.user.role);
    console.log("Query params:", params);

    const result = await query(sql, params);
    
    console.log("Found presentations:", result.rows.length);
    
    // Deduplicate presentations by ID to avoid duplicates
    const uniquePresentations = new Map();
    
    for (const row of result.rows) {
      // If this presentation ID hasn't been seen or this is a newer version, add it
      const lastModifiedDate = row.delivered_upload_date || row.source_upload_date;
      const existingRow = uniquePresentations.get(row.presentation_id);
      const existingModifiedDate = existingRow ? 
        (existingRow.delivered_upload_date || existingRow.source_upload_date) : null;
        
      if (!uniquePresentations.has(row.presentation_id) || 
          (lastModifiedDate && existingModifiedDate && 
           new Date(lastModifiedDate) > new Date(existingModifiedDate))) {
        uniquePresentations.set(row.presentation_id, row);
      }
    }
    
    console.log(`Deduplicated presentations: ${result.rows.length} -> ${uniquePresentations.size}`);
    
    // Process the deduplicated data to ensure consistent field naming
    const processedData = Array.from(uniquePresentations.values()).map(row => ({
      id: row.presentation_id,
      presentation_id: row.presentation_id,
      // New schema fields
      source_file_name: row.source_file_name,
      source_file_path: row.source_file_path,
      source_upload_date: row.source_upload_date,
      delivered_file_name: row.delivered_file_name,
      delivered_file_path: row.delivered_file_path, 
      delivered_upload_date: row.delivered_upload_date,
      // Add uploader information
      source_uploader: row.source_user_id ? {
        user_id: row.source_user_id,
        username: row.source_username
      } : null,
      delivered_by: row.delivered_user_id ? {
        user_id: row.delivered_user_id,
        username: row.delivered_username
      } : null,
      // For backward compatibility
      file_name: row.source_file_name,
      file_path: row.source_file_path,
      upload_date: row.source_upload_date,
      expected_delivery_date: row.expected_delivery_date,
      timezone: row.timezone,
      end_client: row.end_client,
      voice_note_path: row.voice_note_path,
      status: row.status,
      notes: row.notes,
      salesperson_id: row.salesperson_id,
      salesperson: {
        username: row.username,
        email: row.email,
        department: row.department_name,
        region: row.region_name
      }
    }));
    
    // Log the first presentation to debug end_client field
    if (processedData.length > 0) {
      console.log("First presentation end_client field:", processedData[0].end_client);
      console.log("First presentation original row end_client:", result.rows[0].end_client);
    }
    console.log("Mapped first presentation:", processedData.length > 0 ? JSON.stringify(processedData[0], null, 2) : "No presentations");
    
    return NextResponse.json(processedData);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Failed to fetch presentations" },
      { status: 500 }
    );
  }
}

// Helper function to ensure consistent path handling
function getRelativePath(type: 'original' | 'revised' | 'voice', fileName: string) {
  switch (type) {
    case 'original':
      return `uploads/original/${fileName}`;
    case 'revised':
      return `uploads/revised/${fileName}`;
    case 'voice':
      return `uploads/voice-notes/${fileName}`;
  }
}

// Helper function to ensure directories exist
async function ensureDirectoriesExist() {
  const publicPath = join(process.cwd(), "public");
  const paths = [
    join(publicPath, "uploads", "original"),
    join(publicPath, "uploads", "revised"),
    join(publicPath, "uploads", "voice-notes")
  ];
  
  for (const path of paths) {
    if (!existsSync(path)) {
      console.log(`Creating directory: ${path}`);
      await mkdir(path, { recursive: true });
    }
  }
} // Added closing brace

export async function POST(request: NextRequest) {
    console.log("Backend POST: Entered function.");
    const headersObject: { [key: string]: string } = {};
    request.headers.forEach((value, key) => { headersObject[key] = value; });
    console.log("Backend POST: Request Headers:", JSON.stringify(headersObject, null, 2));

    try {
        // Get a clone of the request before we consume it with formData()
        // This allows us to access the raw body if needed
        const requestClone = request.clone();

        const session = await getServerSession(authOptions);
        console.log("Backend POST: Raw session object from getServerSession:", JSON.stringify(session, null, 2));

        if (!session || !session.user || !session.user.id || !session.user.role) {
            console.log('Backend POST: Unauthorized - No session or missing user data.');
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        const currentUserId = session.user.id;
        console.log('Backend POST: Session retrieved for user ID:', currentUserId, 'Role:', session.user.role);

        await ensureDirectoriesExist(); // Ensure upload directories are present

        // Parse the FormData
        const formData = await request.formData();
        console.log('Backend POST: formData object obtained.');

        // For debugging: Log all received FormData entries
        console.log('Backend POST: Iterating formData entries for logging:');
        const receivedKeys: string[] = [];
        // @ts-ignore
        for (const [key, value] of formData.entries()) {
            receivedKeys.push(key);
            console.log(`  Key: "${key}", Value (preview): "${String(value).substring(0, 100)}${String(value).length > 100 ? '...' : ''}", Type: ${typeof value}`);
            // Check if it behaves like a File object without using instanceof File
            if (value && typeof value === 'object' && 'name' in value && 'size' in value && 'type' in value) {
                console.log(`    File details - Name: ${value.name}, Size: ${value.size}, Type: ${value.type}`);
            }
        }
        console.log('Backend POST: All keys found in formData.entries():', receivedKeys.join(', '));

        // Get standard fields from FormData - avoid using specific types
        const file = formData.get('file');
        const expectedDeliveryDate = formData.get('expectedDeliveryDate') as string | null;
        const notes = formData.get('notes') as string | null;
        const audio = formData.get('audio');
        
        // Try to get timezone and endClient from FormData first
        let timezone = formData.get('timezone') as string | null;
        let endClient = formData.get('endClient') as string | null;
        
        if (audio) {
            // Type cast audio to any to access potential properties safely
            const audioObj = audio as any;
            console.log('Backend POST: Voice note file found in upload:', 
                audioObj.name || 'No name available', 
                audioObj.size || 'Size unknown');
        }
        
        // If timezone or endClient are missing, try to extract from raw body text for salespeople
        if ((!timezone || !endClient) && session.user.role === 'salesperson') {
            console.log('Backend POST: timezone or endClient missing from FormData, attempting to extract from raw request...');
            try {
                // Get the raw text and look for our fields
                const rawText = await requestClone.text();
                console.log('Backend POST: Raw request length:', rawText.length);
                
                // Simple regex extraction - find field values in the raw multipart/form-data
                if (!timezone) {
                    const timezoneMatch = rawText.match(/name="timezone"[^\r\n]*[\r\n]+([^\r\n]+)/i);
                    if (timezoneMatch && timezoneMatch[1]) {
                        timezone = timezoneMatch[1].trim();
                        console.log('Backend POST: Extracted timezone from raw request:', timezone);
                    }
                }
                
                if (!endClient) {
                    const endClientMatch = rawText.match(/name="endClient"[^\r\n]*[\r\n]+([^\r\n]+)/i);
                    if (endClientMatch && endClientMatch[1]) {
                        endClient = endClientMatch[1].trim();
                        console.log('Backend POST: Extracted endClient from raw request:', endClient);
                    }
                }
            } catch (error) {
                console.error('Backend POST: Error extracting fields from raw request:', error);
            }
        }

        console.log(`Backend POST: Final timezone value: ${timezone} (Type: ${typeof timezone})`);
        console.log(`Backend POST: Final endClient value: ${endClient} (Type: ${typeof endClient})`);

        if (!file) {
            console.log('Backend POST: Error - No file found in FormData.');
            return NextResponse.json({ message: 'File is required' }, { status: 400 });
        }
        
        // Get file properties safely - use type assertion to access potential properties
        // This is necessary because FormDataEntryValue doesn't have these properties in TypeScript
        // but they might exist at runtime depending on the environment
        const fileObj = file as any;
        const fileProperties = {
            type: typeof fileObj,
            hasName: fileObj.name !== undefined,
            hasSize: fileObj.size !== undefined,
            hasType: fileObj.type !== undefined,
            hasArrayBuffer: typeof fileObj.arrayBuffer === 'function',
            hasBuffer: fileObj.buffer !== undefined,
            hasStream: typeof fileObj.stream === 'function',
            hasPath: fileObj.path !== undefined
        };
        console.log('Backend POST: File properties - ', fileProperties);
        if (!expectedDeliveryDate) {
            console.log('Backend POST: Error - Expected delivery date is required.');
            return NextResponse.json({ message: 'Expected delivery date is required' }, { status: 400 });
        }

        // File handling
        let fileBuffer;
        let originalFileName;
        
        try {
            // Use any type to bypass TypeScript restrictions since FormData can return different types
            // depending on the runtime environment (browser vs Node.js)
            const fileObj = file as any;
            let bufferAcquired = false;
            
            // Method 1: Using arrayBuffer (Web standard)
            if (!bufferAcquired && fileObj.arrayBuffer && typeof fileObj.arrayBuffer === 'function') {
                try {
                    fileBuffer = Buffer.from(await fileObj.arrayBuffer());
                    bufferAcquired = true;
                    console.log('Backend POST: Got file buffer using arrayBuffer()');
                } catch (e: any) {
                    console.log('Backend POST: arrayBuffer method failed:', e.message);
                }
            }
            
            // Method 2: Using buffer property (Node.js)
            if (!bufferAcquired && fileObj.buffer) {
                try {
                    fileBuffer = fileObj.buffer;
                    bufferAcquired = true;
                    console.log('Backend POST: Got file buffer using file.buffer');
                } catch (e: any) {
                    console.log('Backend POST: buffer property method failed:', e.message);
                }
            }
            
            // Method 3: Using stream method (Node.js)
            if (!bufferAcquired && fileObj.stream && typeof fileObj.stream === 'function') {
                try {
                    const chunks = [];
                    for await (const chunk of fileObj.stream()) {
                        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
                    }
                    fileBuffer = Buffer.concat(chunks);
                    bufferAcquired = true;
                    console.log('Backend POST: Got file buffer using stream()');
                } catch (e: any) {
                    console.log('Backend POST: stream method failed:', e.message);
                }
            }
            
            // Method 4: Using text() method (Web standard)
            if (!bufferAcquired && fileObj.text && typeof fileObj.text === 'function') {
                try {
                    const text = await fileObj.text();
                    fileBuffer = Buffer.from(text);
                    bufferAcquired = true;
                    console.log('Backend POST: Got file buffer using text()');
                } catch (e: any) {
                    console.log('Backend POST: text method failed:', e.message);
                }
            }
            
            // Method 5: Direct access if it's already a Buffer
            if (!bufferAcquired && Buffer.isBuffer(fileObj)) {
                fileBuffer = fileObj;
                bufferAcquired = true;
                console.log('Backend POST: File was already a Buffer');
            }
            
            // If all methods failed
            if (!bufferAcquired) {
                throw new Error(`Unable to read file data - no supported methods found. File type: ${typeof file}`);
            }
            
            // Get the original file name safely using multiple possible properties
            originalFileName = fileObj.name || fileObj.filename || fileObj.originalname || 
                               (fileObj.path ? fileObj.path.split('/').pop() : 'unknown-file');
            console.log(`Backend POST: Original file name: ${originalFileName}`);
        } catch (error: any) {
            console.error('Backend POST: Error processing file:', error);
            return NextResponse.json({ 
                message: 'Error processing file', 
                error: error.message,
                fileType: typeof file,
                fileKeys: Object.keys(file || {}).join(', ')
            }, { status: 500 });
        }

        const uniqueFileName = `${Date.now()}-${originalFileName.replace(/\s+/g, '_')}`;
        const relativePath = getRelativePath('original', uniqueFileName);
        const absolutePath = join(process.cwd(), "public", relativePath);

        await writeFile(absolutePath, fileBuffer);
        console.log(`Backend POST: File saved to ${absolutePath}`);
        
        // Voice note handling - using the same robust approach as file handling
        let voiceNotePath = null;
        if (audio) {
            try {
                // Use any type to bypass TypeScript restrictions
                const audioObj = audio as any;
                let audioBuffer;
                let bufferAcquired = false;
                
                // Try all methods in sequence
                // Method 1: Using arrayBuffer
                if (!bufferAcquired && audioObj.arrayBuffer && typeof audioObj.arrayBuffer === 'function') {
                    try {
                        audioBuffer = Buffer.from(await audioObj.arrayBuffer());
                        bufferAcquired = true;
                    } catch (e: any) { console.log('Audio arrayBuffer method failed:', e.message); }
                }
                
                // Method 2: Using buffer property
                if (!bufferAcquired && audioObj.buffer) {
                    try {
                        audioBuffer = audioObj.buffer;
                        bufferAcquired = true;
                    } catch (e: any) { console.log('Audio buffer property method failed:', e.message); }
                }
                
                // Method 3: Using stream method
                if (!bufferAcquired && audioObj.stream && typeof audioObj.stream === 'function') {
                    try {
                        const chunks = [];
                        for await (const chunk of audioObj.stream()) {
                            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
                        }
                        audioBuffer = Buffer.concat(chunks);
                        bufferAcquired = true;
                    } catch (e: any) { console.log('Audio stream method failed:', e.message); }
                }
                
                // Method 4: Using text() method
                if (!bufferAcquired && audioObj.text && typeof audioObj.text === 'function') {
                    try {
                        const text = await audioObj.text();
                        audioBuffer = Buffer.from(text);
                        bufferAcquired = true;
                    } catch (e: any) { console.log('Audio text method failed:', e.message); }
                }
                
                // Method 5: Direct access if it's already a Buffer
                if (!bufferAcquired && Buffer.isBuffer(audioObj)) {
                    audioBuffer = audioObj;
                    bufferAcquired = true;
                }
                
                if (!bufferAcquired) {
                    throw new Error('Unable to read audio data - no supported methods found');
                }
                
                const audioFileName = `voice_note_${Date.now()}.mp3`;
                const voiceRelativePath = getRelativePath('voice', audioFileName);
                const voiceAbsolutePath = join(process.cwd(), "public", voiceRelativePath);
                
                await writeFile(voiceAbsolutePath, audioBuffer);
                console.log(`Backend POST: Voice note saved to ${voiceAbsolutePath}`);
                voiceNotePath = voiceRelativePath;
            } catch (error) {
                console.error('Backend POST: Error processing audio file:', error);
                // Continue without audio file if there's an error
            }
        }

        const presentationStatus = "pending_admin_approval"; // Default status

        // Database insertion
        const insertQuery = `
            INSERT INTO presentations (
                salesperson_id, 
                source_uploaded_by, 
                source_file_name, 
                source_file_path, 
                expected_delivery_date, 
                notes, 
                timezone, 
                end_client, 
                status,
                source_upload_date,
                voice_note_path
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), $10) RETURNING *;
        `;
        
        // Use our extracted timezone and endClient values (which may have come from FormData or raw request)
        const values = [
            currentUserId,          // salesperson_id
            currentUserId,          // source_uploaded_by
            originalFileName,       // source_file_name
            relativePath,           // source_file_path
            expectedDeliveryDate,
            notes,
            timezone,               // Will use the value extracted from either FormData or raw request
            endClient,              // Will use the value extracted from either FormData or raw request
            presentationStatus,
            voiceNotePath           // Voice note path (null if no voice note was uploaded)
        ];

        console.log('Backend POST: Executing insert query with timezone and endClient values:', {
            original_timezone: formData.get('timezone'),          // Original value from FormData.get
            original_endClient: formData.get('endClient'),        // Original value from FormData.get
            final_timezone: timezone,                            // Final value after potential extraction
            final_endClient: endClient,                          // Final value after potential extraction
            role: session.user.role
        });

        const result = await query(insertQuery, values);
        console.log('Backend POST: Presentation saved to DB with ID:', result.rows[0].presentation_id);

        return NextResponse.json({ 
            message: 'Presentation uploaded successfully', 
            data: {
                id: result.rows[0].presentation_id,
                savedTimezone: timezone,
                savedEndClient: endClient
            } 
        }, { status: 201 });

    } catch (error) {
        console.error('Backend POST: Critical error in API route handler:', error);
        let errorMessage = 'Internal Server Error';
        if (error instanceof Error) {
            errorMessage = error.message;
            console.error('Backend POST: Error message:', error.message);
            console.error('Backend POST: Error stack:', error.stack);
        }
        return NextResponse.json({ message: 'Internal Server Error', error: errorMessage }, { status: 500 });
    }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const {
      presentation_id,
      revised_file_path,
      status,
    } = await req.json();

    if (!presentation_id) {
        return NextResponse.json(
            { error: "Presentation ID is required" },
            { status: 400 }
        );
    }

    // Check if user has permission to update this presentation
    const client = await pool.connect();
    try {
        const checkResult = await client.query(
            `SELECT p.*, u.department_id, u.region_id
             FROM presentations p
             JOIN users u ON p.salesperson_id = u.user_id
             WHERE p.presentation_id = $1`,
            [presentation_id]
        );

        if (checkResult.rows.length === 0) {
            return NextResponse.json(
                { error: "Presentation not found" },
                { status: 404 }
            );
        }

        const presentation = checkResult.rows[0];

        // Check permissions based on role
        if (session?.user.role === "salesperson" && presentation.salesperson_id !== session.user.id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        } else if (session?.user.role === "admin" && presentation.department_id !== session.user.department_id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        // Update the presentation without feedback field which was removed
        const result = await client.query(
            `UPDATE presentations 
             SET revised_file_path = $1, status = $2
             WHERE presentation_id = $3 RETURNING *`,
            [revised_file_path, status, presentation_id]
        );

        return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Error updating presentation:", error);
    return NextResponse.json(
      { error: "Failed to update presentation" },
      { status: 500 }
    );
  }
} 
