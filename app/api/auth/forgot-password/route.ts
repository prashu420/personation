import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { sign } from "jsonwebtoken";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    // Check if user exists
    const userResult = await query(
      "SELECT user_id, username FROM users WHERE email = $1 AND is_active = true",
      [email]
    );

    if (userResult.rows.length === 0) {
      // Don't reveal if user exists or not for security
      return NextResponse.json({ success: true });
    }

    // Generate JWT token with 1-hour expiry
    const resetToken = sign(
      { email, type: 'password_reset' },
      process.env.NEXTAUTH_SECRET || 'your-development-secret',
      { expiresIn: '1h' }
    );

    // Generate reset URL
    const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
    const resetUrl = `${baseUrl}/auth/reset-password?token=${resetToken}`;

    // For development: Log the reset URL to console
    console.log('\n=== Password Reset Link ===');
    console.log(`User: ${userResult.rows[0].username}`);
    console.log(`Email: ${email}`);
    console.log(`Reset Link: ${resetUrl}`);
    console.log('========================\n');

    return NextResponse.json({ 
      success: true,
      // For development, include the reset URL in the response
      development: {
        resetUrl,
        message: "Check the console for the reset link"
      }
    });
  } catch (error) {
    console.error("Password reset request error:", error);
    return NextResponse.json(
      { error: "Failed to process password reset request" },
      { status: 500 }
    );
  }
} 