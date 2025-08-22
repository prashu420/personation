import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import verificationCodeManager from "@/lib/verification-codes";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const { email, code } = await request.json();

    if (!email || !code) {
      return NextResponse.json(
        { error: "Email and verification code are required" },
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
      "SELECT user_id, username FROM users WHERE email = $1 AND is_active = true",
      [email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found or inactive" },
        { status: 400 }
      );
    }

    // Code is valid - return success
    return NextResponse.json({
      success: true,
      message: "Verification code is valid. You can now reset your password.",
      user_id: verificationResult.userId
    });

  } catch (error) {
    console.error("Error verifying reset code:", error);
    return NextResponse.json(
      { error: "Failed to verify reset code" },
      { status: 500 }
    );
  }
}
