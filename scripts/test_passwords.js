const { Client } = require('../node_modules/pg');
const dns = require('dns');

dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '9.9.9.9']);

const host = "aws-0-ap-southeast-1.pooler.supabase.com";
const user = "postgres.yvtjfpimtzkfbkholubc";
const passwords = [
  "SprintlyApp@2026*",
  "SprintlyApp@2026",
  "SprintlyApp2026*",
  "SprintlyApp2026",
  "SprintifyApp@2026*",
  "SprintifyApp@2026",
  "SprintifyApp2026*",
  "SprintifyApp2026",
  "Sprintify@2026*",
  "Sprintify@2026",
  "Sprintify2026*",
  "Sprintify2026",
  "Sprintify",
  "SprintlyApp@2025*",
  "SprintlyApp@2025",
  "SprintifyApp@2025*",
  "SprintifyApp@2025",
  "SprintlyApp%402026*",
  "SprintifyApp%402026*"
];

async function test() {
  for (const pw of passwords) {
    console.log(`Testing password: ${pw}...`);
    const client = new Client({
      host,
      port: 6543,
      database: "postgres",
      user,
      password: pw,
      connectionTimeoutMillis: 3000
    });
    try {
      await client.connect();
      console.log(`>>> SUCCESS WITH PASSWORD: ${pw} <<<`);
      await client.end();
      return;
    } catch (err) {
      console.log(`  Failed: ${err.message}`);
    }
  }
  console.log("All passwords failed.");
}

test();
