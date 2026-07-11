const bcrypt = require('../node_modules/bcryptjs');

const serviceKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl2dGpmcGltdHprZmJraG9sdWJjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MzU1OTI5OSwiZXhwIjoyMDk5MTM1Mjk5fQ.hLhH3NGUU3o5zZRitJ1FdhPFACw3j9me58rUgZJ07Bw";
const supabaseUrl = "https://yvtjfpimtzkfbkholubc.supabase.co";

const seedUsers = [
  {
    name: "Admin User",
    email: "admin@sprintly.com",
    role: "admin",
    password: "admin123",
    avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=admin"
  },
  {
    name: "Manager User",
    email: "manager@sprintly.com",
    role: "manager",
    password: "manager123",
    avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=manager"
  },
  {
    name: "Member User",
    email: "member@sprintly.com",
    role: "member",
    password: "member123",
    avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=member"
  }
];

async function seed() {
  console.log("Seeding users...");

  for (const user of seedUsers) {
    const salt = bcrypt.genSaltSync(10);
    const password_hash = bcrypt.hashSync(user.password, salt);

    const payload = {
      name: user.name,
      email: user.email,
      role: user.role,
      password_hash: password_hash,
      avatar: user.avatar
    };

    const targetUrl = `${supabaseUrl}/rest/v1/users`;

    try {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "apikey": serviceKey,
          "Authorization": `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          "Prefer": "resolution=merge-duplicates" // If supported, or just insert
        },
        body: JSON.stringify(payload)
      });

      console.log(`Seeding user '${user.email}' status:`, res.status, res.statusText);
      if (res.status !== 201 && res.status !== 200 && res.status !== 204) {
        const errText = await res.text();
        console.error(`  Error seeding user:`, errText);
      }
    } catch (e) {
      console.error(`  Fetch error:`, e.message);
    }
  }

  console.log("Seeding process completed.");
}

seed();
