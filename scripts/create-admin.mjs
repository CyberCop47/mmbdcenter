import "dotenv/config";
import bcrypt from "bcryptjs";
import pg from "pg";

const phone = process.env.INITIAL_ADMIN_PHONE?.trim();
const password = process.env.INITIAL_ADMIN_PASSWORD;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be configured before creating an admin.");
}
if (!phone || phone.length > 32) {
  throw new Error("INITIAL_ADMIN_PHONE must contain 1 to 32 characters.");
}
if (!password || Buffer.byteLength(password, "utf8") > 72) {
  throw new Error("INITIAL_ADMIN_PASSWORD must contain 1 to 72 UTF-8 bytes.");
}

const passwordHash = await bcrypt.hash(password, 12);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

try {
  const result = await pool.query(
    `INSERT INTO "User"
      ("phone", "passwordHash", "name", "dealership", "role", "isActivated", "createdAt", "updatedAt")
     VALUES ($1, $2, 'Admin', 'Nitrous Auto', 'ADMIN', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     RETURNING "id"`,
    [phone, passwordHash],
  );
  console.log(`Created admin account with id ${result.rows[0].id}.`);
} catch (error) {
  console.error("Could not create admin account", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
