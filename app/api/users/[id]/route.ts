import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import bcrypt from "bcryptjs";
import { deleteMultipleFilesFromGCS } from "@/lib/cloudStorage";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await request.json();
    const {
      username,
      email,
      password,
      role,
      department_id,
      region_id,
      is_active,
    } = data;

    // Validate required fields
    if (!username || !email || !role) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Check if username or email already exists for other users
    const existingUser = await query(
      "SELECT * FROM users WHERE (username = $1 OR email = $2) AND user_id != $3",
      [username, email, params.id]
    );

    if (existingUser.rows.length > 0) {
      return NextResponse.json(
        { error: "Username or email already exists" },
        { status: 400 }
      );
    }

    // Prepare update query
    let updateQuery = `
      UPDATE users 
      SET username = $1,
          email = $2,
          role = $3,
          department_id = $4,
          region_id = $5,
          is_active = $6
    `;
    const queryParams = [
      username,
      email,
      role,
      department_id || null,
      region_id || null,
      is_active,
    ];

    // Add password update if provided
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updateQuery += `, password = $${queryParams.length + 1}`;
      queryParams.push(hashedPassword);
    }

    updateQuery += ` WHERE user_id = $${queryParams.length + 1} RETURNING *`;
    queryParams.push(params.id);

    const result = await query(updateQuery, queryParams);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Remove password from response
    const { password: _, ...userWithoutPassword } = result.rows[0];
    return NextResponse.json(userWithoutPassword);
  } catch (error) {
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Handle foreign key constraints by cleaning up related records
    // Delete notifications for this user
    await query(
      "DELETE FROM notifications WHERE user_id = $1",
      [params.id]
    );

    // Delete audit log entries for this user
    await query(
      "DELETE FROM audit_log WHERE user_id = $1",
      [params.id]
    );

    // Delete presentation comments by this user
    await query(
      "DELETE FROM presentation_comments WHERE user_id = $1",
      [params.id]
    );

    // Delete approval history entries by this user
    await query(
      "DELETE FROM approval_history WHERE approved_by = $1",
      [params.id]
    );

    // Update presentations to set delivered_by to NULL if it references this user
    await query(
      "UPDATE presentations SET delivered_by = NULL WHERE delivered_by = $1",
      [params.id]
    );

    // Get all presentations owned by this user (salesperson_id or source_uploaded_by)
    const userPresentations = await query(
      `SELECT presentation_id, source_file_path, delivered_file_path, voice_note_path
       FROM presentations
       WHERE salesperson_id = $1 OR source_uploaded_by = $1`,
      [params.id]
    );

    // Delete all presentations owned by this user
    if (userPresentations.rows.length > 0) {
      console.log(`Deleting ${userPresentations.rows.length} presentations for user ${params.id}`);

      for (const presentation of userPresentations.rows) {
        const presentationId = presentation.presentation_id;

        // Collect all file paths that need to be deleted from Google Cloud Storage
        const filesToDelete = [];

        if (presentation.source_file_path) {
          filesToDelete.push(presentation.source_file_path);
        }

        if (presentation.delivered_file_path) {
          filesToDelete.push(presentation.delivered_file_path);
        }

        if (presentation.voice_note_path) {
          filesToDelete.push(presentation.voice_note_path);
        }

        // Delete files from Google Cloud Storage
        if (filesToDelete.length > 0) {
          try {
            console.log(`Deleting ${filesToDelete.length} files from GCS for presentation ${presentationId}`);
            const deletionResult = await deleteMultipleFilesFromGCS(filesToDelete);

            if (deletionResult.failed.length > 0) {
              console.warn(`Some files could not be deleted from GCS for presentation ${presentationId}:`, deletionResult.failed);
            }
          } catch (error) {
            console.error(`Error deleting files from GCS for presentation ${presentationId}:`, error);
            // Continue with database deletion even if file deletion fails
          }
        }

        // Delete related database records for this presentation
        try {
          // Delete audit log entries
          await query("DELETE FROM audit_log WHERE presentation_id = $1", [presentationId]);

          // Delete approval history entries
          await query("DELETE FROM approval_history WHERE presentation_id = $1", [presentationId]);

          // Delete presentation comments
          await query("DELETE FROM presentation_comments WHERE presentation_id = $1", [presentationId]);

          // Delete notifications related to this presentation
          await query("DELETE FROM notifications WHERE presentation_id = $1", [presentationId]);

          // Finally delete the presentation
          await query("DELETE FROM presentations WHERE presentation_id = $1", [presentationId]);

          console.log(`Successfully deleted presentation ${presentationId} and all related data`);
        } catch (error) {
          console.error(`Error deleting presentation ${presentationId} from database:`, error);
          return NextResponse.json(
            { error: `Failed to delete presentation ${presentationId}: ${error instanceof Error ? error.message : String(error)}` },
            { status: 500 }
          );
        }
      }
    }

    // Now delete the user
    const result = await query(
      "DELETE FROM users WHERE user_id = $1 RETURNING *",
      [params.id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      { message: "User deleted successfully" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error deleting user:", error);
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
} 