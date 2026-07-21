import { spawnSync } from "node:child_process";

type HostedCommand = {
  label: string;
  script: string;
  args: string[];
};

const APPLY_SEQUENCE: HostedCommand[] = [
  { label: "schema migration", script: "migrate.ts", args: ["--apply", "--allow-production"] },
  { label: "backfill dry run", script: "backfill.ts", args: ["--allow-production"] },
  { label: "backfill apply", script: "backfill.ts", args: ["--apply", "--allow-production"] },
  { label: "parity apply", script: "parity.ts", args: ["--apply", "--allow-production"] },
  { label: "rollback verification", script: "rollback-verify.ts", args: ["--apply", "--allow-production"] },
];

const ENABLE_TABLE_CANARY: HostedCommand[] = [
  { label: "enable table-read canary", script: "cutover-control.ts", args: ["--enable-table"] },
];

const ROLLBACK_BLOB_READS: HostedCommand[] = [
  { label: "switch reads to blob mirror", script: "cutover-control.ts", args: ["--rollback-blob"] },
  { label: "post-switch rollback verification", script: "rollback-verify.ts", args: ["--apply", "--allow-production"] },
];

function run(command: HostedCommand): void {
  console.log(`[phase9-hosted] starting ${command.label}`);
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", `scripts/persistence/${command.script}`, ...command.args],
    {
      cwd: process.cwd(),
      env: { ...process.env, NODE_ENV: "production" },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command.label} failed with exit code ${result.status ?? "unknown"}`);
  console.log(`[phase9-hosted] completed ${command.label}`);
}

function main(): void {
  const operation = process.env.PHASE9_HOSTED_OPERATION;
  if (!operation) return;
  const commands = operation === "apply-migrate-backfill-parity"
    ? APPLY_SEQUENCE
    : operation === "enable-table-canary"
      ? ENABLE_TABLE_CANARY
      : operation === "rollback-blob-reads"
        ? ROLLBACK_BLOB_READS
        : undefined;
  if (!commands) throw new Error(`Unsupported PHASE9_HOSTED_OPERATION: ${operation}`);
  for (const command of commands) run(command);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
