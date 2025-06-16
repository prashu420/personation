require('dotenv').config();
const { Client } = require('pg');

// Parse connection string manually to ensure proper connection
const connectionString = process.env.DATABASE_URL;
console.log('Trying to connect with:', connectionString.replace(/:(.*?)@/, ':***@'));

const matches = connectionString.match(/postgresql:\/\/(.*?):(.*?)@(.*?):(\d+)\/(.*?)(?:\?.*)?$/);

if (!matches) {
  console.error('Invalid connection string format');
  process.exit(1);
}

const [, user, password, host, port, database] = matches;
console.log(`Parsed connection details:
  User: ${user}
  Host: ${host}
  Port: ${port}
  Database: ${database}
  SSL: enabled (rejectUnauthorized: false)
`);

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

async function testConnection() {
  try {
    console.log('Connecting to database...');
    await client.connect();
    console.log('Connection successful!');
    
    // Test a simple query
    const result = await client.query('SELECT NOW()');
    console.log('Database time:', result.rows[0].now);
    
    // Test user table
    const userCount = await client.query('SELECT COUNT(*) FROM users');
    console.log('Number of users in database:', userCount.rows[0].count);
    
    await client.end();
    console.log('Connection closed');
  } catch (error) {
    console.error('Connection error:', error);
  }
}

testConnection();
