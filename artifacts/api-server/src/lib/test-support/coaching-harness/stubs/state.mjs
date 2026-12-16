// Shared mutable state for the harness. Lives on globalThis so the stub modules and the test see the same object
// even though the loader creates the stub modules separately from the test's own imports.
export function state() {
  return (globalThis.__okassHarness ??= {
    routes: [],            // { file, method, path, handlers }
    uses: [],              // { file, args } — router.use() calls (recorded, never run)
    currentFile: "",
    tokens: new Map(),     // bearer token -> AuthUser
    memberships: new Map(),// userId -> { workspaceId, name, planKey, status, role }
    dbCalls: [],           // every db.* call since the last reset()
    tableRows: new Map(),  // table name -> rows returned by any query whose first table is that one (tests set and clear it)
    poolQuery: async () => { throw new Error("pool.query not configured by this test"); },
    logs: [],              // every logger.* call: { level, args }
    dbQueries: [],         // the same queries with their tables / where / values, for tenant-scope checks
    currentUserId: null,
    reset() { this.dbCalls = []; this.dbQueries = []; this.currentUserId = null; },
  });
}
