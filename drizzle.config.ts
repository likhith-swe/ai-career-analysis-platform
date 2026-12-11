import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { DEFAULT_LOCAL_DATABASE_URL, parseDatabaseCredentials } from "./src/db/connection-config";

config({ path: ".env.local" });
config();

const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_LOCAL_DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: parseDatabaseCredentials(databaseUrl),
});
