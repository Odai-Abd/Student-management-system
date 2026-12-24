require("./src/config/env");

const app = require("./src/app");
const { testConnection } = require("./src/config/db");

const PORT = process.env.PORT || "5000";

if (!process.env.JWT_SECRET) {
  console.warn("Warning: JWT_SECRET is missing. Authentication will not work.");
}
if (!process.env.DATABASE_URL) {
  console.warn("Warning: DATABASE_URL is missing. Database connection is unavailable.");
}

testConnection()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to connect to the database:", error.message);
    process.exit(1);
  });
