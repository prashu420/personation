import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.user.role !== "sub_admin") {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const regionId = session.user.region_id;
    const userId = session.user.id; // Use session.user.id which is set correctly in auth-options.ts

    if (!regionId || !userId) {
      return NextResponse.json(
        { error: "Region ID or User ID not found" },
        { status: 400 }
      );
    }
    
    console.log("Sub-admin API - Using user ID:", userId, "and region ID:", regionId);

    const result = await query(
      `SELECT 
        p.presentation_id as id,
        p.presentation_id,
        p.source_file_name,
        p.source_file_path,
        p.source_upload_date,
        p.delivered_file_name,
        p.delivered_file_path,
        p.delivered_upload_date,
        p.expected_delivery_date,
        p.timezone,
        p.end_client,
        p.voice_note_path,
        p.status,
        p.notes,
        source_u.user_id as source_user_id,
        source_u.username as source_username,
        delivered_u.user_id as delivered_user_id,
        delivered_u.username as delivered_username,
        u.user_id as salesperson_id,
        u.username,
        u.email,
        d.department_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      JOIN users source_u ON p.source_uploaded_by = source_u.user_id
      LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE u.region_id = $1 
      AND u.is_active = true
      ORDER BY p.source_upload_date DESC`,
      [regionId]
    );

    // Fetch comments for all presentations in one query
    const ids = result.rows.map(row => row.id);
    let commentsMap: Record<number, any[]> = {};
    if (ids.length > 0) {
      const commentsResult = await query(
        `SELECT pc.comment_id, pc.presentation_id, pc.user_id, u.username, pc.comment_text, pc.created_at
         FROM presentation_comments pc
         JOIN users u ON pc.user_id = u.user_id
         WHERE pc.presentation_id = ANY($1::int[]) ORDER BY pc.created_at ASC`,
        [ids]
      );
      commentsMap = commentsResult.rows.reduce((acc, c) => {
        if (!acc[c.presentation_id]) acc[c.presentation_id] = [];
        acc[c.presentation_id].push(c);
        return acc;
      }, {} as Record<number, any[]>);
    }

    // Transform the data to include salesperson info and comments
    const presentations = result.rows.map(row => {
      // Debug logging
      console.log('Sub-admin API - Processing row:', JSON.stringify({
        id: row.id,
        presentation_id: row.presentation_id,
        source_file_name: row.source_file_name,
        end_client: row.end_client,
        timezone: row.timezone
      }));
      
      return {
        // Core fields
        id: row.id,
        presentation_id: row.presentation_id,
        
        // Source file fields
        source_file_name: row.source_file_name,
        source_file_path: row.source_file_path,
        source_upload_date: row.source_upload_date,
        source_user_id: row.source_user_id,
        source_username: row.source_username,
        
        // Delivered file fields
        delivered_file_name: row.delivered_file_name,
        delivered_file_path: row.delivered_file_path,
        delivered_upload_date: row.delivered_upload_date,
        delivered_user_id: row.delivered_user_id,
        delivered_username: row.delivered_username,
        
        // Common fields
        expected_delivery_date: row.expected_delivery_date,
        timezone: row.timezone || null,
        end_client: row.end_client || null,
        voice_note_path: row.voice_note_path,
        status: row.status,
        notes: row.notes,
        
        // For backward compatibility
        file_name: row.source_file_name,  // Map to source_file_name for compatibility
        file_path: row.source_file_path,   // Map to source_file_path for compatibility
        upload_date: row.source_upload_date,
        
        // Related entities
        salesperson: {
          username: row.username,
          email: row.email,
          department: row.department_name
        },
        comments: commentsMap[row.id] || []
      };
    });

    // Log the first presentation for debugging
    if (presentations.length > 0) {
      console.log('Sub-admin API - First presentation end_client:', presentations[0].end_client);
      console.log('Sub-admin API - Sample of returned data:', JSON.stringify({
        id: presentations[0].id,
        end_client: presentations[0].end_client
      }));
    }
    
    return NextResponse.json(presentations);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}