// TEST-ONLY: the gate tests call every write route from one process, so lift the real write limiter.
process.env.RATE_LIMIT_WRITE_MAX ??= "100000";
// OKASS Android Phase 1C-X — test-only module hook registration. See hooks.mjs.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
