import { state } from "./state.mjs";
const VERBS = ["get", "post", "put", "patch", "delete", "all"];
export function Router() {
  const s = state();
  const file = s.currentFile;
  const r = {};
  for (const v of VERBS) {
    r[v] = (path, ...handlers) => {
      if (typeof path !== "string") return r; // a regexp / array path: not used by the coaching routers
      s.routes.push({ file, method: v.toUpperCase(), path, handlers });
      return r;
    };
  }
  r.use = (...args) => { s.uses.push({ file, args }); return r; };
  r.route = () => r;
  return r;
}
const express = () => ({ use() {}, get() {}, post() {}, listen() {} });
express.Router = Router;
express.json = () => (_q, _s, n) => n();
express.urlencoded = express.json;
express.raw = express.json;
export default express;
