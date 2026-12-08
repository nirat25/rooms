import { afterAll, describe, it } from "vitest";
import { runStoreContract } from "@rooms/core/testing";
import { freshPostgresStore, hasPostgres, newPool } from "./helpers";

if (hasPostgres) {
  const pool = newPool();
  afterAll(() => pool.end());
  runStoreContract("postgres", () => freshPostgresStore(pool));
} else {
  describe("Store contract: postgres", () => {
    it.skip("SKIPPED: set ROOMS_TEST_DATABASE_URL to run the Postgres suites (see README)", () => {});
  });
  console.warn("[@rooms/store] ROOMS_TEST_DATABASE_URL is not set: Postgres suites are skipped.");
}
