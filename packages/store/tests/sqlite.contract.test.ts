import { afterAll } from "vitest";
import { runStoreContract } from "@rooms/core/testing";
import { createSqliteStore } from "../src/sqlite";
import { cleanTempDirs, tempDbPath } from "./helpers";

runStoreContract("sqlite :memory:", () => createSqliteStore({ path: ":memory:" }));
runStoreContract("sqlite file", () => createSqliteStore({ path: tempDbPath() }));

afterAll(cleanTempDirs);
