import { pathToFileURL, fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { state } from "./stubs/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const routesDir = join(here, "../../../routes");

/** Import a real route file once and return the routes it registered. */
export async function loadRoutes(file) {
  const s = state();
  const before = s.routes.length;
  s.currentFile = file;
  await import(pathToFileURL(join(routesDir, `${file}.ts`)).href);
  return s.routes.slice(before).filter((r) => r.file === file);
}

/**
 * Drive one registered route the way Express does: run each handler in order, advancing only when it calls next().
 * Returns { status, body, dbCalls, reachedHandler, threw }.
 * `reachedHandler` is true when the LAST handler (the route's own) started — i.e. every guard let the request through.
 */
export async function invoke(route, { token, params = {}, body = {}, query = {}, headers = {} } = {}) {
  const s = state();
  s.reset();
  const user = token ? s.tokens.get(token) : undefined;
  s.currentUserId = user ? user.userId : null;

  const req = {
    method: route.method, path: route.path, originalUrl: route.path, url: route.path,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    params, body, query, cookies: {}, ip: "127.0.0.1",
    get(h) { return this.headers[String(h).toLowerCase()]; },
    header(h) { return this.get(h); },
    log: { info() {}, warn() {}, error() {}, debug() {} },
  };
  let done; const finished = new Promise((r) => (done = r));
  const out = { status: 200, body: undefined, headers: {}, ended: false };
  const end = () => { out.ended = true; done(); };
  const res = {
    headersSent: false,
    status(c) { out.status = c; return this; },
    sendStatus(c) { out.status = c; end(); return this; },
    json(b) { out.body = b; end(); return this; },
    send(b) { out.body = b; end(); return this; },
    end() { end(); return this; },
    set(k, v) { out.headers[k] = v; return this; },
    setHeader(k, v) { out.headers[k] = v; return this; },
    header(k, v) { out.headers[k] = v; return this; },
    type() { return this; }, contentType() { return this; }, attachment() { return this; },
    redirect() { end(); return this; }, on() { return this; }, once() { return this; },
    locals: {},
  };

  const hs = route.handlers;
  let idx = 0, reachedHandler = false, threw = null;
  const run = async () => {
    while (idx < hs.length && !out.ended) {
      const h = hs[idx++];
      const isLast = idx === hs.length;
      if (isLast) reachedHandler = true;
      let advanced = false;
      const next = (err) => { advanced = true; if (err) { threw = err; end(); } };
      try { await h(req, res, next); } catch (e) { threw = e; end(); }
      if (!advanced) break; // handler ended the response (or stopped) without calling next()
    }
    done();
  };
  await run();
  await Promise.race([finished, new Promise((r) => setTimeout(r, 50))]);
  return { status: out.status, body: out.body, dbCalls: [...s.dbCalls], reachedHandler, threw, ended: out.ended };
}

export const harness = () => state();
