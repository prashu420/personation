import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import verificationCodeManager from "@/lib/verification-codes";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    if (!email) {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    // Check if user exists
    const userResult = await query(
      "SELECT user_id, username, email FROM users WHERE email = $1 AND is_active = true",
      [email]
    );

    if (userResult.rows.length === 0) {
      // Don't reveal if email exists or not for security
      return NextResponse.json({
        message: "If an account with this email exists, you will receive a password reset code."
      });
    }

    const user = userResult.rows[0];

    // Generate 6-digit verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Store code using the verification code manager
    verificationCodeManager.set(user.email, verificationCode, user.user_id, 2); // 2 minutes expiration

    // Send email with verification code
    const emailTemplate = {
      subject: "Password Reset Verification Code",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">Password Reset Request</h2>
          <p>Hello ${user.username},</p>

          <p>You have requested to reset your password. Please use the verification code below:</p>

          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 5px; text-align: center; margin: 20px 0;">
            <h1 style="color: #f5a623; font-size: 32px; margin: 0; letter-spacing: 5px;">${verificationCode}</h1>
          </div>

          <p><strong>This code will expire in 2 minutes.</strong></p>

          <p>If you did not request this password reset, please ignore this email.</p>

          <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">
          <p style="color: #666; font-size: 12px; text-align: center;">
            <strong>This is an automated message from AIssyst, please do not reply to this email.</strong>
          </p>
        </div>
      `
    };

    await sendEmail(user.email, emailTemplate.subject, emailTemplate.html);

    return NextResponse.json({
      message: "If an account with this email exists, you will receive a password reset code."
    });

  } catch (error) {
    console.error("Error in forgot password:", error);
    return NextResponse.json(
      { error: "Failed to process password reset request" },
      { status: 500 }
    );
  }
}