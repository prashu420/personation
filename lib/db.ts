import { Pool, types } from 'pg';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Configure pg to return timestamp types as strings
// OID 1114 = TIMESTAMP WITHOUT TIME ZONE
// OID 1184 = TIMESTAMP WITH TIME ZONE
types.setTypeParser(1114, (stringValue) => stringValue);
types.setTypeParser(1184, (stringValue) => stringValue);

// Parse connection string manually to ensure proper connection like in seed-all-users.js
const connectionString = process.env.DATABASE_URL || '';
const matches = connectionString.match(/postgresql:\/\/(.*?):(.*?)@(.*?):(\d+)\/(.*?)(?:\?.*)?$/);

if (!matches) {
  console.error('Invalid connection string format');
  // Don't exit process here as it would crash the server
}

let poolConfig: any;

if (matches) {
  const [, user, password, host, port, database] = matches;
  // Create pool with parsed connection parameters
  poolConfig = {
    user,
    password,
    host,
    port: parseInt(port),
    database,
    ssl: {
      rejectUnauthorized: false
    }
  };
} else {
  // Fallback to connection string if parsing fails
  poolConfig = {
    connectionString: process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false
    }
  };
}

const pool = new Pool(poolConfig);


// Test the connection
pool.on('connect', () => {
  console.log('Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
  process.exit(-1);
});

export async function query(text: string, params?: any[]) {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text, duration, rows: res.rowCount });
    return res;
  } catch (error) {
    console.error('Error executing query', { text, error });
    throw error;
  }
}

export default pool; 