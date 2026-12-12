// OKASS Android Phase 1C-X — test-only module hook registration. See hooks.mjs.
import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
