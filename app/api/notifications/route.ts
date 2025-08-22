import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import pool from '../../../lib/db';

// Use the shared database connection
const db = pool;

// GET /api/notifications - Get all notifications for the current user
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Get query parameters
    const searchParams = request.nextUrl.searchParams;
    const isReadParam = searchParams.get('is_read');
    const limit = parseInt(searchParams.get('limit') || '50');
    
    // Build query conditions
    let queryConditions = 'WHERE user_id = $1';
    const queryParams: any[] = [session.user.id];
    
    if (isReadParam !== null) {
      const isRead = isReadParam === 'true';
      queryConditions += ' AND is_read = $2';
      queryParams.push(isRead);
    }
    
    // Fetch notifications
    const result = await db.query(
      `SELECT * FROM user_notifications_view 
       ${queryConditions}
       ORDER BY created_at DESC 
       LIMIT $${queryParams.length + 1}`,
      [...queryParams, limit]
    );
    
    return NextResponse.json(result.rows);
    
  } catch (error: any) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}

// POST /api/notifications - Create a new notification
export async function POST(request: NextRequest) {
  try {
    console.log('----------------------------------------------');
    console.log('POST /api/notifications - Request received');
    console.log(`API REQUEST TIME: ${new Date().toISOString()}`);
    
    // Log request headers for debugging
    const headers: any = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });
    console.log('Request headers:', JSON.stringify(headers, null, 2));
    
    const session = await getServerSession(authOptions);
    console.log('Session data:', session ? JSON.stringify(session, null, 2) : 'No session');
    
    if (!session?.user?.id) {
      console.log('POST /api/notifications - Unauthorized, no session user ID');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.log(`POST /api/notifications - Authenticated as user ID: ${session.user.id}, role: ${session.user.role || 'unknown'}`);

    
    // Parse request body
    const body = await request.json();
    console.log('Notification request body:', JSON.stringify(body, null, 2));
    
    const { user_ids, presentation_id, message, notification_type } = body;
    
    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      console.log('POST /api/notifications - Missing user_ids array', user_ids);
      return NextResponse.json(
        { error: 'user_ids array is required' },
        { status: 400 }
      );
    }
    
    if (!message || !notification_type) {
      console.log('POST /api/notifications - Missing message or notification_type');
      return NextResponse.json(
        { error: 'message and notification_type are required fields' },
        { status: 400 }
      );
    }
    
    // Create notifications for each user
    const notifications = [];
    
    // Check database connection
    try {
      await db.query('SELECT NOW()');
      console.log('Database connection successful');
    } catch (dbError) {
      console.error('Database connection failed:', dbError);
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
    
    console.log(`Creating notifications for ${user_ids.length} users with presentation_id: ${presentation_id}`);
    
    for (const user_id of user_ids) {
      try {
        console.log(`Creating notification for user_id: ${user_id}`);
        
        const result = await db.query(
          `INSERT INTO notifications 
           (user_id, presentation_id, message, notification_type)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [user_id, presentation_id, message, notification_type]
        );
        
        console.log(`Notification created with ID: ${result.rows[0]?.notification_id || 'unknown'}`);
        notifications.push(result.rows[0]);
      } catch (insertError: any) {
        console.error(`Error creating notification for user ${user_id}:`, insertError);
        // Continue to next user instead of failing the entire request
      }
    }
    
    console.log(`Successfully created ${notifications.length} notifications`);
    return NextResponse.json({ success: true, notifications });
    
  } catch (error: any) {
    console.error('Error creating notification:', error);
    return NextResponse.json(
      { error: `Failed to create notification: ${error.message || error}` },
      { status: 500 }
    );
  }
}
