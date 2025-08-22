import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import bcrypt from "bcryptjs";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log('[USERS-API] Fetching users in alphabetical order');

    const users = await query(`
      SELECT
        u.user_id as id,
        u.username,
        u.email,
        u.role,
        u.department_id,
        u.region_id,
        u.is_active,
        d.department_name,
        r.region_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.department_id
      LEFT JOIN regions r ON u.region_id = r.region_id
      ORDER BY u.username ASC
    `);

    // If include_passwords is true, fetch passwords separately
    const url = new URL(request.url);
    const includePasswords = url.searchParams.get("include_passwords") === "true";
    let passwords = {};

    if (includePasswords) {
      const passwordsResult = await query(`
        SELECT user_id as id, password
        FROM users
      `);
      passwords = passwordsResult.rows.reduce((acc: any, user: any) => {
        acc[user.id] = user.password;
        return acc;
      }, {});
    }

    return NextResponse.json({
      users: users.rows,
      passwords: includePasswords ? passwords : undefined
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    return NextResponse.json(
      { error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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
    if (!username || !email || !password || !role) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Check if username or email already exists
    const existingUser = await query(
      "SELECT * FROM users WHERE username = $1 OR email = $2",
      [username, email]
    );

    if (existingUser.rows.length > 0) {
      return NextResponse.json(
        { error: "Username or email already exists" },
        { status: 400 }
      );
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert new user
    const result = await query(
      `INSERT INTO users (
        username, email, password, role, department_id, region_id, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING user_id, username, email, role, department_id, region_id, is_active`,
      [
        username,
        email,
        hashedPassword,
        role,
        department_id || null,
        region_id || null,
        is_active,
      ]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("Error creating user:", error);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const data = await req.json();
    const { id, username, email, password, role, department_id, region_id, is_active } = data;

    if (!id) {
      return NextResponse.json(
        { error: "User ID is required" },
        { status: 400 }
      );
    }

    // Start building the update query
    let updateFields = [
      "username = $1",
      "email = $2",
      "role = $3",
      "department_id = $4",
      "region_id = $5",
      "is_active = $6"
    ];
    let values = [username, email, role, department_id, region_id, is_active];
    let valueIndex = 7;

    // If password is provided, add it to the update
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updateFields.push(`password = $${valueIndex}`);
      values.push(hashedPassword);
      valueIndex++;
    }

    // Add the user_id as the last parameter
    values.push(id);

    const queryString = `
      UPDATE users 
      SET ${updateFields.join(", ")}
      WHERE user_id = $${valueIndex}
      RETURNING user_id, username, email, role, department_id, region_id, is_active
    `;

    const result = await query(queryString, values);

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== "super_admin") {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { user_id } = await req.json();

    if (!user_id) {
      return NextResponse.json(
        { error: "User ID is required" },
        { status: 400 }
      );
    }

    const result = await query(
      "DELETE FROM users WHERE user_id = $1 RETURNING *",
      [user_id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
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