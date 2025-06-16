import { query } from "./lib/db";
import dotenv from 'dotenv';

// Force reload environment variables
dotenv.config();

async function testConnection() {
  console.log("Testing database connection...");
  console.log("Using connection string:", process.env.DATABASE_URL?.replace(/:[^:@]*@/, ":****@")); // Hide password
  
  try {
    console.log("Attempting to connect...");
    const result = await query("SELECT NOW() as current_time");
    console.log("Connection successful!");
    console.log("Database time:", result.rows[0].current_time);
    
    try {
      // Check if tables exist
      console.log("Checking if tables exist...");
      const tablesResult = await query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
      `);
      
      if (tablesResult.rows.length === 0) {
        console.log("No tables found in the database. You need to create the schema first.");
      } else {
        console.log("Tables in database:", tablesResult.rows.map(row => row.table_name).join(", "));
      }
    } catch (e) {
      console.error("Error checking tables:", e);
    }
  } catch (error) {
    console.error("Failed to connect to database:");
    console.error(error);
  }
}

testConnection();
