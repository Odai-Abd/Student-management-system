const fs = require("fs");
const path = require("path");
require("../src/config/env");
const { pool } = require("../src/config/db");

const migrationFile =
  process.argv[2] || path.join(__dirname, "002_attendance_and_registrar.sql");

async function runMigration() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }

  const sql = fs.readFileSync(path.resolve(migrationFile), "utf8");
  await pool.query(sql);
  console.log(`Migration applied: ${path.basename(migrationFile)}`);
}

runMigration()
  .catch((error) => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
