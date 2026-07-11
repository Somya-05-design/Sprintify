const { Client } = require('../node_modules/pg');
const fs = require('fs');
const path = require('path');
const dns = require('dns');

dns.setServers(['8.8.8.8', '8.8.4.4']);

const envPath = path.join(__dirname, '../.env.local');
let connectionString = '';
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const env = {};
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let value = match[2] || '';
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.substring(1, value.length - 1);
      } else if (value.startsWith("'") && value.endsWith("'")) {
        value = value.substring(1, value.length - 1);
      }
      env[match[1]] = value.trim();
    }
  });
  // Prefer DATABASE_URL for primary connection
  connectionString = env.DATABASE_URL || env.DIRECT_URL;
}

if (!connectionString) {
  connectionString = "postgresql://postgres.yvtjfpimtzkfbkholubc:SprintlyApp%402026*@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true";
}

async function run() {
  const url = new URL(connectionString);
  const clientConfig = {
    host: url.hostname,
    port: url.port || 5432,
    database: url.pathname.slice(1).split('?')[0],
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };

  // If remote database, enforce SSL
  if (!url.hostname.includes('localhost') && !url.hostname.includes('127.0.0.1')) {
    clientConfig.ssl = { rejectUnauthorized: false };
  }

  const client = new Client(clientConfig);
  await client.connect();
  console.log("Connected to Supabase PostgreSQL database.");

  try {
    // 1. Run schema.sql
    console.log("Running schema.sql...");
    const schemaSql = fs.readFileSync(path.join(__dirname, '../supabase/schema.sql'), 'utf8');
    await client.query(schemaSql);
    console.log("schema.sql executed successfully.");

    // 2. Run realtime.sql
    console.log("Running realtime.sql...");
    const realtimeSql = fs.readFileSync(path.join(__dirname, '../supabase/realtime.sql'), 'utf8');
    await client.query(realtimeSql);
    console.log("realtime.sql executed successfully.");

  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
