import { MemoryStore } from "../src";
import { runStoreContract } from "../src/testing/contract";

runStoreContract("MemoryStore", () => new MemoryStore());
