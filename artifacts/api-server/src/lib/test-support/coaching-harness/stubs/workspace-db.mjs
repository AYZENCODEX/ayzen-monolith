import { state } from "./state.mjs";

// A table stand-in: `T.workspaceId` is a column marker, so drizzle-style conditions become readable trees.
export function table(name) {
  const cols = new Map();
  return new Proxy({ __table: name }, {
    get(t, key) {
      if (key in t) return t[key];
      if (typeof key === "symbol" || key === "then") return undefined;
      if (!cols.has(key)) cols.set(key, { __col: true, table: name, name: key });
      return cols.get(key);
    },
  });
}

function newQuery(kind) {
  const s = state();
  const q = { kind, tables: [], where: null, on: [], values: null, set: null, sql: null };
  s.dbQueries.push(q);
  s.dbCalls.push(kind);
  return q;
}

// A thenable query builder: it records what it is told and resolves to `rows`.
function builder(q, rows) {
  const b = new Proxy(function () {}, {
    get(_t, key) {
      if (key === "then") return (res, rej) => Promise.resolve((q.tables[0] && state().tableRows.get(q.tables[0])) ?? rows).then(res, rej);
      if (key === "from") return (t) => { if (t?.__table) q.tables.push(t.__table); return b; };
      if (/^(inner|left|right|full|cross)Join$/.test(String(key))) return (t, on) => { if (t?.__table) q.tables.push(t.__table); if (on) q.on.push(on); return b; };
      if (key === "where") return (c) => { q.where = q.where ? { __op: "and", args: [q.where, c] } : c; return b; };
      if (key === "set") return (v) => { q.set = v; return b; };
      if (key === "values") return (v) => { q.values = v; return b; };
      return () => b;
    },
    apply: () => b,
  });
  return b;
}

export const db = {
  select() {
    const s = state();
    const first = s.dbCalls.length === 0;
    const q = newQuery("select");
    // The very first query of a request is requireCoachingPermission -> loadMembership(userId).
    const m = first && s.currentUserId != null ? s.memberships.get(s.currentUserId) : undefined;
    return builder(q, first ? (m ? [m] : []) : []);
  },
  selectDistinct() { return db.select(); },
  insert(t) { const q = newQuery("insert"); if (t?.__table) q.tables.push(t.__table); return builder(q, []); },
  update(t) { const q = newQuery("update"); if (t?.__table) q.tables.push(t.__table); return builder(q, []); },
  delete(t) { const q = newQuery("delete"); if (t?.__table) q.tables.push(t.__table); return builder(q, []); },
  execute(x) { const q = newQuery("execute"); q.sql = x; return Promise.resolve({ rows: [] }); },
  transaction(fn) { state().dbCalls.push("transaction"); return fn(db); },
  query: new Proxy({}, { get: () => ({ findFirst: async () => { state().dbCalls.push("query"); return undefined; }, findMany: async () => { state().dbCalls.push("query"); return []; } }) }),
};

// `pool.query` is configured per test (an in-memory emulation of the few statements the code under test runs).
export const pool = { query: (...a) => state().poolQuery(...a) };
