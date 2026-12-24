const { Pool } = require("pg");
require("./env");

const shouldUseSsl =
  process.env.NODE_ENV === "production" ||
  process.env.NODE_ENV === "development" ||
  process.env.PGSSL === "true";

function buildConnectionString(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("uselibpqcompat");
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const pool = new Pool({
  connectionString: buildConnectionString(process.env.DATABASE_URL),
  ssl: shouldUseSsl
    ? { rejectUnauthorized: false }
    : false,
});

const testConnection = async () => {
  await pool.query("SELECT 1");
};

module.exports = { pool, testConnection };