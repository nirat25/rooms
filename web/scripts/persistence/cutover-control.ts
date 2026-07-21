import { connect, withAdvisoryLock } from "./shared";

type CutoverRow = {
  read_mode: "blob" | "table";
  dual_write_enabled: boolean;
  last_parity_verified_at: Date | null;
  last_rollback_verified_at: Date | null;
};

async function main(): Promise<void> {
  const action = process.argv[2];
  if (action !== "--enable-table" && action !== "--rollback-blob") {
    throw new Error("Usage: cutover-control.ts --enable-table|--rollback-blob");
  }

  const client = await connect(true);
  try {
    await withAdvisoryLock(client, "htmlcollab-cutover-control-v1", async () => {
      const current = (
        await client.query<CutoverRow>(
          `SELECT read_mode,dual_write_enabled,last_parity_verified_at,last_rollback_verified_at
           FROM persistence_cutover_state WHERE singleton=TRUE FOR UPDATE`,
        )
      ).rows[0];
      if (!current) throw new Error("persistence_cutover_state singleton is missing");

      const openIssues = Number(
        (await client.query<{ count: string }>("SELECT count(*)::text AS count FROM migration_issues WHERE status='open'"))
          .rows[0]?.count ?? -1,
      );
      if (openIssues !== 0) throw new Error(`Cutover blocked by ${openIssues} open migration issue(s)`);

      if (action === "--enable-table") {
        if (!current.last_parity_verified_at || !current.last_rollback_verified_at) {
          throw new Error("Table canary requires recorded parity and rollback verification evidence");
        }
        await client.query(
          "UPDATE persistence_cutover_state SET read_mode='table',dual_write_enabled=TRUE,updated_at=now() WHERE singleton=TRUE",
        );
      } else {
        await client.query(
          "UPDATE persistence_cutover_state SET read_mode='blob',dual_write_enabled=TRUE,updated_at=now() WHERE singleton=TRUE",
        );
      }

      const updated = (
        await client.query<CutoverRow>(
          `SELECT read_mode,dual_write_enabled,last_parity_verified_at,last_rollback_verified_at
           FROM persistence_cutover_state WHERE singleton=TRUE`,
        )
      ).rows[0];
      console.log(
        JSON.stringify({
          operation: "phase9_cutover_control",
          action: action === "--enable-table" ? "enable_table_canary" : "rollback_blob_reads",
          readMode: updated?.read_mode,
          dualWriteEnabled: updated?.dual_write_enabled,
          parityEvidencePresent: Boolean(updated?.last_parity_verified_at),
          rollbackEvidencePresent: Boolean(updated?.last_rollback_verified_at),
          openMigrationIssues: openIssues,
        }),
      );
    });
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
