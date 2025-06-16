require('dotenv').config();
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

// Parse connection string manually to ensure proper connection
const connectionString = process.env.DATABASE_URL;
const matches = connectionString.match(/postgresql:\/\/(.*?):(.*?)@(.*?):(\d+)\/(.*?)(?:\?.*)?$/);

if (!matches) {
  console.error('Invalid connection string format');
  process.exit(1);
}

const [, user, password, host, port, database] = matches;

const client = new Client({
  user,
  password,
  host,
  port: parseInt(port),
  database,
  ssl: {
    rejectUnauthorized: false
  }
});

async function seedUsers() {
  try {
    console.log('Connecting to database...');
    await client.connect();
    
    // First, create departments
    console.log('Creating departments...');
    const departments = await client.query(`
      INSERT INTO departments (department_name) 
      VALUES ('Sales'), ('Marketing'), ('Operations')
      RETURNING department_id
    `);
    
    console.log('Departments created:', departments.rows);
    
    // Then create regions for each department
    console.log('Creating regions...');
    const regions = await client.query(`
      INSERT INTO regions (region_name, department_id) 
      VALUES 
        ('North Region', $1),
        ('South Region', $1),
        ('East Region', $2),
        ('West Region', $2),
        ('Central Region', $3)
      RETURNING region_id, region_name, department_id
    `, [departments.rows[0].department_id, departments.rows[1].department_id, departments.rows[2].department_id]);
    
    console.log('Regions created:', regions.rows);
    
    // Create users with hashed passwords
    const users = [
      // Super Admin (use different credentials from test user)
      {
        username: "realadmin",
        email: "realadmin@example.com",
        password: "RealAdmin@123",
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

    console.log('Inserting users...');
    // Insert users with hashed passwords
    for (const userData of users) {
      try {
        const hashedPassword = await bcrypt.hash(userData.password, 10);
        const result = await client.query(`
          INSERT INTO users (
            username, email, password, role, 
            department_id, region_id, is_active
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING user_id, username, role
        `, [
          userData.username,
          userData.email,
          hashedPassword,
          userData.role,
          userData.department_id,
          userData.region_id,
          true
        ]);
        console.log(`User created: ${userData.username} (${userData.role})`);
      } catch (err) {
        console.error(`Error creating user ${userData.username}:`, err.message);
      }
    }

    console.log("Users seeded successfully!");
  } catch (error) {
    console.error("Error seeding users:", error.message);
  } finally {
    await client.end();
  }
}

seedUsers();
