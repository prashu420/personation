import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/auth-options";
import { query } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { presentation_id, comment_text } = await request.json();
    if (!presentation_id || !comment_text) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }
    await query(
      `INSERT INTO presentation_comments (presentation_id, user_id, comment_text) VALUES ($1, $2, $3)`,
      [presentation_id, session.user.user_id, comment_text]
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Failed to add comment" }, { status: 500 });
  }
}
