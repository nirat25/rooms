import { Client } from "pg";
import {
  expectedMigrationChecksums,
  persistenceAdapterFromEnvironment,
  sslModeForEnvironment,
} from "../../src/server/persistence/startup";

type TableName = "collab_state" | "schema_migrations" | "persistence_cutover_state";

function safeDatabaseIdentity(databaseUrl: string): { host: string; database: string } {
  const parsed = new URL(databaseUrl);
  return {
    host: parsed.hostname,
    database: parsed.pathname.replace(/^\//, "").split("/")[0] ?? "",
  };
}

function sslOptions(mode: ReturnType<typeof sslModeForEnvironment>): false | { rejectUnauthorized: boolean } {
  if (mode === "disable") return false;
  return { rejectUnauthorized: mode === "verify-full" };
}

async function tableExists(client: Client, table: TableName): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>("SELECT to_regclass($1) IS NOT NULL AS exists", [`public.${table}`]);
  return result.rows[0]?.exists === true;
}

async function main(): Promise<void> {
  if (process.env.PHASE9_HOSTED_PREFLIGHT !== "1") return;

  const productionEnvironment: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production" };
  const adapter = persistenceAdapterFromEnvironment(productionEnvironment);
  if (adapter !== "postgres") throw new Error("Hosted preflight requires the Postgres adapter");
  if (process.env.COLLAB_JSON_DB_PATH) throw new Error("Hosted preflight refuses COLLAB_JSON_DB_PATH");

  const databaseUrl = process.env.DATABASE_URL!;
  const sslPolicy = sslModeForEnvironment(productionEnvironment);
  const client = new Client({ connectionString: databaseUrl, ssl: sslOptions(sslPolicy) });
  await client.connect();

  try {
    const transport = (client as unknown as { connection?: { stream?: { encrypted?: boolean; authorized?: boolean } } }).connection?.stream;
    const clientTransportTls = transport?.encrypted === true;
    if (!clientTransportTls) throw new Error("Hosted database client transport is not using TLS");

    const tlsResult = await client.query<{ ssl: boolean; version: string | null; cipher: string | null }>(
      "SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()",
    );
    const tls = tlsResult.rows[0];

    const legacyTableExists = await tableExists(client, "collab_state");
    const migrationLedgerExists = await tableExists(client, "schema_migrations");
    const cutoverStateExists = await tableExists(client, "persistence_cutover_state");
    const legacyRowCount = legacyTableExists
      ? Number((await client.query<{ count: string }>("SELECT count(*)::text AS count FROM collab_state")).rows[0]?.count ?? 0)
      : 0;

    const expected = expectedMigrationChecksums();
    let migrationLedger: { status: "absent" | "exact"; applied: number; expected: number } = {
      status: "absent",
      applied: 0,
      expected: expected.length,
    };
    if (migrationLedgerExists) {
      const rows = (
        await client.query<{ migration_id: string; checksum: string }>(
          "SELECT migration_id, checksum FROM schema_migrations ORDER BY migration_id",
        )
      ).rows;
      const actual = new Map(rows.map((row) => [row.migration_id, row.checksum]));
      if (actual.size !== rows.length || actual.size !== expected.length) {
        throw new Error("Hosted migration ledger does not exactly match the committed manifest");
      }
      for (const migration of expected) {
        if (actual.get(migration.id) !== migration.checksum) {
          throw new Error(`Hosted migration ledger checksum mismatch: ${migration.id}`);
        }
      }
      migrationLedger = { status: "exact", applied: rows.length, expected: expected.length };
    }

    console.log(
      JSON.stringify(
        {
          operation: "phase9_hosted_preflight",
          adapter,
          ...safeDatabaseIdentity(databaseUrl),
          sslPolicy,
          clientTransportTls,
          clientCertificateAuthorized: transport?.authorized ?? null,
          serverReportedTls: tls?.ssl ?? null,
          serverReportedTlsVersion: tls?.version ?? null,
          serverReportedTlsCipher: tls?.cipher ?? null,
          nextAuthSecretPresent: Boolean(process.env.NEXTAUTH_SECRET),
          jsonFallbackConfigured: false,
          legacySource: { tableExists: legacyTableExists, rowCount: legacyRowCount },
          migrationLedger,
          cutoverStateExists,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
