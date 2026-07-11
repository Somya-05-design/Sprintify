const { Client } = require('../node_modules/pg');
const dns = require('dns');

dns.setServers(['8.8.8.8', '8.8.4.4']);

const regions = [
  'us-west-1', 'us-west-2', 'us-east-1', 'us-east-2',
  'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1',
  'ap-southeast-1', 'ap-southeast-2', 'ap-northeast-1', 'ap-northeast-2',
  'sa-east-1', 'ca-central-1', 'ap-south-1'
];

const projectRef = "yvtjfpimtzkfbkholubc";
const password = "SprintlyApp@2026*";

async function testRegions() {
  for (const region of regions) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    const connectionString = `postgresql://postgres.${projectRef}:${password}@${host}:6543/postgres?pgbouncer=true`;
    console.log(`Testing region ${region} (${host})...`);
    
    const client = new Client({ connectionString, connectionTimeoutMillis: 5000 });
    try {
      await client.connect();
      console.log(`>>> SUCCESS in region ${region}! <<<`);
      await client.end();
      return;
    } catch (err) {
      const msg = err.message || "";
      if (msg.includes("not found")) {
        // Tenant not found in this region
        console.log(`  Tenant not found in ${region}.`);
      } else if (msg.includes("password authentication failed")) {
        console.log(`  >>> FOUND tenant in ${region}, but password auth failed!`);
        await client.end();
      } else {
        console.log(`  Error in ${region}: ${msg}`);
      }
    }
  }
  console.log("Finished testing all regions.");
}

testRegions();
