import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";
import { toDate, formatInTimeZone } from 'date-fns-tz';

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

    if (session.user.role !== "admin") {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const departmentId = session.user.department_id;

    if (!departmentId) {
      return NextResponse.json(
        { error: "Department ID not found" },
        { status: 400 }
      );
    }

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
        d.department_name,
        r.region_name
      FROM presentations p
      JOIN users u ON p.salesperson_id = u.user_id
      JOIN users source_u ON p.source_uploaded_by = source_u.user_id
      LEFT JOIN users delivered_u ON p.delivered_by = delivered_u.user_id
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      WHERE u.department_id = $1 
      AND u.is_active = true
      ORDER BY p.expected_delivery_date ASC`,
      [departmentId]
    );

    // Debug the query results
    console.log('Admin API - query returned rows:', result.rows.length);
    if (result.rows.length > 0) {
      console.log('First row sample:', result.rows[0]);
      console.log('Available fields in first row:', Object.keys(result.rows[0]).join(', '));
    }

    // ***** ADD THIS LOGGING BLOCK *****
    if (result.rows && result.rows.length > 0) {
        const sampleRowForDebug = result.rows.find(r => r.presentation_id === 15) || result.rows[0];
        if (sampleRowForDebug) {
            console.log(
                '[Admin API] DEBUGGING RAW DB VALUE - expected_delivery_date:', 
                sampleRowForDebug.expected_delivery_date, 
                '(type:', typeof sampleRowForDebug.expected_delivery_date, ')'
            );
        }
    }
    // ***** END OF LOGGING BLOCK *****

    // Transform the data to include salesperson info in the expected format
    const presentations = result.rows.map((row: any) => {
      let finalExpectedDeliveryDate = row.expected_delivery_date; // Default to what DB gave

      // For dates with timezone information, just leave them as they are
      // The expected_delivery_date is a string like "2025-06-23 10:39:00" and timezone is a separate field
      // We'll handle the timezone conversion on the client side
      if (row.expected_delivery_date && typeof row.expected_delivery_date === 'string') {
        // Just keep the date string as is and let the frontend handle timezone conversion
        finalExpectedDeliveryDate = row.expected_delivery_date;
        
        // Log for debugging
        console.log(`[Admin API] Using date string directly for ID ${row.id}: ${row.expected_delivery_date} (${row.timezone})`);
      } 
      else if (row.expected_delivery_date && row.timezone) {
        // This case suggests setTypeParser might not be working as expected if type is not string.
        console.warn(`[Admin API] expected_delivery_date for ID ${row.id} was not a string. Type: ${typeof row.expected_delivery_date}. Value: ${row.expected_delivery_date}. This may lead to incorrect time conversions.`);
      }

      const presentationObject = {
        id: row.id,
        presentation_id: row.presentation_id,
        source_file_name: row.source_file_name,
        source_file_path: row.source_file_path,
        source_upload_date: row.source_upload_date,
        source_uploaded_by: {
          user_id: row.source_user_id,
          username: row.source_username
        },
        delivered_file_name: row.delivered_file_name,
        delivered_file_path: row.delivered_file_path,
        delivered_upload_date: row.delivered_upload_date,
        delivered_by: row.delivered_user_id ? {
          user_id: row.delivered_user_id,
          username: row.delivered_username
        } : null,
        expected_delivery_date: finalExpectedDeliveryDate,
        timezone: row.timezone, // Directly from DB
        end_client: row.end_client, // Add end client field
        voice_note_path: row.voice_note_path,
        status: row.status || 'pending', // Keep existing default
        notes: row.notes,
        // Backward compatibility fields (if needed by frontend)
        file_name: row.source_file_name,
        file_path: row.source_file_path,
        upload_date: row.source_upload_date,
        // Salesperson info (nested)
        salesperson_id: row.salesperson_id,
        salesperson: {
          username: row.username, // This is u.username from the query
          email: row.email,
          department: row.department_name,
          region: row.region_name
        }
      };

      // Detailed log for a specific ID or all rows if needed
      // Focusing on ID 15 as an example, adjust if the relevant ID changes
      if (row.presentation_id === 15) { 
        console.log(`[Admin API] Raw DB row for ID ${row.presentation_id}:`, JSON.stringify(row));
        console.log(`[Admin API] Mapped presentation object for ID ${row.presentation_id}:`, JSON.stringify(presentationObject));
      }

      return presentationObject;
    });

    return NextResponse.json(presentations);
  } catch (error) {
    console.error("Error fetching presentations:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}