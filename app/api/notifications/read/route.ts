import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import pool from '../../../../lib/db';

// Use the shared database connection
const db = pool;

// PUT /api/notifications/read - Mark all or specific notifications as read
export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { notification_ids } = await request.json();
    
    // If specific notification IDs are provided, mark those as read
    // Otherwise, mark all notifications for the user as read
    let result;
    
    if (notification_ids && Array.isArray(notification_ids) && notification_ids.length > 0) {
      // Mark specific notifications as read, ensuring they belong to the user
      result = await db.query(
        `UPDATE notifications 
         SET is_read = TRUE 
         WHERE notification_id = ANY($1) 
         AND user_id = $2
         RETURNING *`,
        [notification_ids, session.user.id]
      );
    } else {
      // Mark all notifications for the user as read
      result = await db.query(
        `UPDATE notifications 
         SET is_read = TRUE 
         WHERE user_id = $1 
         AND is_read = FALSE
         RETURNING *`,
        [session.user.id]
      );
    }
    
    return NextResponse.json({
      success: true,
      updated: result.rowCount,
      notifications: result.rows
    });
    
  } catch (error: any) {
    console.error('Error marking notifications as read:', error);
    return NextResponse.json(
      { error: 'Failed to update notifications' },
      { status: 500 }
    );
  }
}
