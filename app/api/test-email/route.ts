import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { 
  sendEmail, 
  notifyPresentationUploaded, 
  notifyStatusChanged, 
  notifyCommentAdded, 
  notifyDeliveredFileUploaded,
  getUserEmailsByRole 
} from "@/lib/email";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { testType, presentationId } = await request.json();

    let result;

    switch (testType) {
      case "simple":
        // Test simple email sending
        result = await sendEmail(
          "k.prashant@aissyst.com", // Use the SMTP user email for testing
          "Test Email from Presentation System",
          `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Test Email</h2>
              <p>This is a test email from the Presentation Management System.</p>
              <p>If you receive this email, the email configuration is working correctly.</p>
              <p style="color: #666; font-size: 12px;">Sent at: ${new Date().toLocaleString()}</p>
            </div>
          `
        );
        break;

      case "presentation_uploaded":
        if (!presentationId) {
          return NextResponse.json({ error: "presentationId required for this test" }, { status: 400 });
        }
        await notifyPresentationUploaded(presentationId);
        result = { success: true, message: "Presentation upload notification sent" };
        break;

      case "status_changed":
        if (!presentationId) {
          return NextResponse.json({ error: "presentationId required for this test" }, { status: 400 });
        }
        await notifyStatusChanged(presentationId, "pending", "work_in_progress", session.user.user_id);
        result = { success: true, message: "Status change notification sent" };
        break;

      case "comment_added":
        if (!presentationId) {
          return NextResponse.json({ error: "presentationId required for this test" }, { status: 400 });
        }
        await notifyCommentAdded(presentationId, "This is a test comment for email notification.", "source", session.user.user_id);
        result = { success: true, message: "Comment notification sent" };
        break;

      case "delivered_file":
        if (!presentationId) {
          return NextResponse.json({ error: "presentationId required for this test" }, { status: 400 });
        }
        await notifyDeliveredFileUploaded(presentationId, session.user.user_id);
        result = { success: true, message: "Delivered file notification sent" };
        break;

      case "user_roles":
        // Test getting user emails by role
        const superAdmins = await getUserEmailsByRole(['super_admin']);
        const admins = await getUserEmailsByRole(['admin']);
        const subAdmins = await getUserEmailsByRole(['sub_admin']);
        const salespersons = await getUserEmailsByRole(['salesperson']);
        
        result = {
          success: true,
          usersByRole: {
            super_admin: superAdmins,
            admin: admins,
            sub_admin: subAdmins,
            salesperson: salespersons
          }
        };
        break;

      default:
        return NextResponse.json({ error: "Invalid test type" }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Email test error:", error);
    return NextResponse.json(
      { error: "Failed to test email", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      message: "Email test endpoint",
      availableTests: [
        {
          type: "simple",
          description: "Send a simple test email to your email address",
          method: "POST",
          body: { testType: "simple" }
        },
        {
          type: "presentation_uploaded",
          description: "Test presentation upload notification",
          method: "POST",
          body: { testType: "presentation_uploaded", presentationId: "number" }
        },
        {
          type: "status_changed",
          description: "Test status change notification",
          method: "POST",
          body: { testType: "status_changed", presentationId: "number" }
        },
        {
          type: "comment_added",
          description: "Test comment notification",
          method: "POST",
          body: { testType: "comment_added", presentationId: "number" }
        },
        {
          type: "delivered_file",
          description: "Test delivered file notification",
          method: "POST",
          body: { testType: "delivered_file", presentationId: "number" }
        },
        {
          type: "user_roles",
          description: "Test getting user emails by role",
          method: "POST",
          body: { testType: "user_roles" }
        }
      ]
    });
  } catch (error) {
    console.error("Email test endpoint error:", error);
    return NextResponse.json(
      { error: "Failed to get test info" },
      { status: 500 }
    );
  }
}
