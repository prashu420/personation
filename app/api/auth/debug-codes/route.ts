import { NextResponse } from "next/server";
import verificationCodeManager from "@/lib/verification-codes";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    // Only enable in development
    if (process.env.NODE_ENV !== 'development') {
      return NextResponse.json({ error: "Not available in production" }, { status: 403 });
    }

    const allCodes = verificationCodeManager.getAll();
    
    return NextResponse.json({
      message: "Current verification codes",
      codes: allCodes,
      count: allCodes.length,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("Error getting debug codes:", error);
    return NextResponse.json(
      { error: "Failed to get debug codes" },
      { status: 500 }
    );
  }
}
