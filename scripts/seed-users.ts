import { Pool } from 'pg';
import dotenv from "dotenv";
import bcrypt from "bcryptjs";

// Load environment variables
dotenv.config();

// Set up connection with explicit SSL settings
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

// Helper function for database queries
async function query(text: string, params?: any[]) {
  console.log('Executing query:', { text });
  try {
    const res = await pool.query(text, params);
    console.log('Query completed:', { rowCount: res.rowCount });
    return res;
  } catch (error: any) {
    console.error('Query error:', error.message);
    throw error;
  }
}

async function seedUsers() {
  try {
    // First, create departments
    const departments = await query(
      `INSERT INTO departments (department_name) 
       VALUES ('Sales'), ('Marketing'), ('Operations')
       RETURNING department_id`
    );

    // Then create regions for each department
    const regions = await query(
      `INSERT INTO regions (region_name, department_id) 
       VALUES 
         ('North Region', $1),
         ('South Region', $1),
         ('East Region', $2),
         ('West Region', $2),
         ('Central Region', $3)
       RETURNING region_id`,
      [departments.rows[0].department_id, departments.rows[1].department_id, departments.rows[2].department_id]
    );

    // Create users with hashed passwords
    const users = [
      // Super Admin
      {
        username: "superadmin",
        email: "superadmin@example.com",
        password: "SuperAdmin@123",
        role: "super_admin",
        department_id: null,
        region_id: null
      },
      // Admin for Sales department
      {
        username: "salesadmin",
        email: "salesadmin@example.com",
        password: "SalesAdmin@123",
        role: "admin",
        department_id: departments.rows[0].department_id,
        region_id: null
      },
      // Admin for Marketing department
      {
        username: "marketingadmin",
        email: "marketingadmin@example.com",
        password: "MarketingAdmin@123",
        role: "admin",
        department_id: departments.rows[1].department_id,
        region_id: null
      },
      // Sub-Admin for North Region
      {
        username: "northsubadmin",
        email: "northsubadmin@example.com",
        password: "NorthSubAdmin@123",
        role: "sub_admin",
        department_id: departments.rows[0].department_id,
        region_id: regions.rows[0].region_id
      },
      // Sub-Admin for South Region
      {
        username: "southsubadmin",
        email: "southsubadmin@example.com",
        password: "SouthSubAdmin@123",
        role: "sub_admin",
        department_id: departments.rows[0].department_id,
        region_id: regions.rows[1].region_id
      },
      // Salesperson 1 (North Region)
      {
        username: "salesperson1",
        email: "salesperson1@example.com",
        password: "SalesPerson1@123",
        role: "salesperson",
        department_id: departments.rows[0].department_id,
        region_id: regions.rows[0].region_id
      },
      // Salesperson 2 (South Region)
      {
        username: "salesperson2",
        email: "salesperson2@example.com",
        password: "SalesPerson2@123",
        role: "salesperson",
        department_id: departments.rows[0].department_id,
        region_id: regions.rows[1].region_id
      },
      // Salesperson 3 (East Region)
      {
        username: "salesperson3",
        email: "salesperson3@example.com",
        password: "SalesPerson3@123",
        role: "salesperson",
        department_id: departments.rows[1].department_id,
        region_id: regions.rows[2].region_id
      }
    ];

    // Insert users with hashed passwords
    for (const user of users) {
      const hashedPassword = await bcrypt.hash(user.password, 10);
      await query(
        `INSERT INTO users (
          username, email, password, role, 
          department_id, region_id, is_active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          user.username,
          user.email,
          hashedPassword,
          user.role,
          user.department_id,
          user.region_id,
          true
        ]
      );
    }

    console.log("Users seeded successfully!");
  } catch (error) {
    console.error("Error seeding users:", error);
  }
}

seedUsers(); 