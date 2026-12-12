// Recording stand-ins for the drizzle-orm operators the coaching code uses. They build plain trees the tests can read.
const op = (name) => (...args) => ({ __op: name, args });
export const eq = op("eq"), ne = op("ne"), gt = op("gt"), gte = op("gte"), lt = op("lt"), lte = op("lte");
export const and = op("and"), or = op("or"), not = op("not");
export const inArray = op("inArray"), notInArray = op("notInArray");
export const isNull = op("isNull"), isNotNull = op("isNotNull");
export const like = op("like"), ilike = op("ilike"), between = op("between"), exists = op("exists");
export const asc = op("asc"), desc = op("desc");
export const count = op("count"), sum = op("sum"), max = op("max"), min = op("min"), avg = op("avg");
export function sql(strings, ...values) { return { __sql: true, strings: [...strings], values }; }
sql.raw = (s) => ({ __sql: true, strings: [String(s)], values: [] });
sql.join = (parts, sep) => ({ __sql: true, strings: [""], values: [{ __op: "join", args: [parts, sep] }] });
sql.identifier = (n) => ({ __sql: true, strings: [String(n)], values: [] });
sql.placeholder = (n) => ({ __sql: true, strings: [`:${n}`], values: [] });
