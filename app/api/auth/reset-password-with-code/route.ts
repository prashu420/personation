import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import bcrypt from "bcryptjs";
import verificationCodeManager from "@/lib/verification-codes";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const { email, code, newPassword } = await request.json();

    if (!email || !code || !newPassword) {
      return NextResponse.json(
        { error: "Email, verification code, and new password are required" },
        { status: 400 }
      );
    }

    // Validate password strength
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long" },
        { status: 400 }
      );
    }

    // Verify the code using the verification code manager
    const verificationResult = verificationCodeManager.verify(email, code);

    if (!verificationResult.valid) {
      const storedData = verificationCodeManager.get(email);
      if (!storedData) {
        return NextResponse.json(
          { error: "No verification code found for this email. Please request a new one." },
          { status: 400 }
        );
      } else {
        return NextResponse.json(
          { error: "Invalid verification code" },
          { status: 400 }
        );
      }
    }

    // Verify user still exists and is active
    const userResult = await query(
      "SELECT user_id FROM users WHERE email = $1 AND is_active = true",
      [email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found or inactive" },
        { status: 400 }
      );
    }

    const user = userResult.rows[0];

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update user password
    await query(
      "UPDATE users SET password = $1 WHERE user_id = $2",
      [hashedPassword, user.user_id]
    );

    // Delete the used verification code
    verificationCodeManager.delete(email);

    return NextResponse.json({
      success: true,
      message: "Password has been reset successfully. You can now login with your new password."
    });

  } catch (error) {
    console.error("Error resetting password:", error);
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500 }
    );
  }
}
