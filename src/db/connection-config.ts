import { rootCertificates } from "node:tls";
import type { PoolConfig } from "pg";

export const DEFAULT_LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Parses a PostgreSQL connection string into explicit credentials with Node's
 * built-in Mozilla root CAs so TLS verification succeeds even when SSL_CERT_FILE
 * is scoped to an HTTP proxy certificate.
 */
export function parseDatabaseCredentials(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const sslmode = url.searchParams.get("sslmode")?.toLowerCase();
  const isLocal = LOCAL_HOSTS.has(url.hostname);
  const useSsl = sslmode !== "disable" && (Boolean(sslmode) || !isLocal);

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    ssl: useSsl ? { ca: [...rootCertificates], rejectUnauthorized: true } : (false as const),
  };
}

/** Builds a pg PoolConfig from a PostgreSQL URL. */
export function buildPoolConfig(databaseUrl: string): PoolConfig {
  const creds = parseDatabaseCredentials(databaseUrl);
  if (creds.ssl) return creds;
  return {
    host: creds.host,
    port: creds.port,
    user: creds.user,
    password: creds.password,
    database: creds.database,
  };
}
