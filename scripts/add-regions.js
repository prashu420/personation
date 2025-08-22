const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

async function addRegions() {
  try {
    console.log('Connecting to database...');
    
    // First, let's see what regions currently exist
    const existingRegions = await pool.query('SELECT * FROM regions ORDER BY region_id');
    console.log('Existing regions:');
    console.table(existingRegions.rows);
    
    // Add the new regions
    console.log('\nAdding new regions...');
    
    const insertQuery = `
      INSERT INTO regions (region_name, department_id) 
      VALUES 
        ('Strategy', 1),
        ('APAC', 1)
      ON CONFLICT (region_name) DO NOTHING
      RETURNING *;
    `;
    
    const result = await pool.query(insertQuery);
    
    if (result.rows.length > 0) {
      console.log('Successfully added regions:');
      console.table(result.rows);
    } else {
      console.log('Regions already exist or no new regions were added.');
    }
    
    // Show all regions after insertion
    const allRegions = await pool.query('SELECT * FROM regions ORDER BY region_id');
    console.log('\nAll regions after insertion:');
    console.table(allRegions.rows);
    
  } catch (error) {
    console.error('Error adding regions:', error);
  } finally {
    await pool.end();
  }
}

addRegions();
