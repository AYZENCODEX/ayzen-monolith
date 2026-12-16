import { state } from "./state.mjs";
const mk = (level) => (...args) => { state().logs.push({ level, args }); };
export const logger = { info: mk("info"), warn: mk("warn"), error: mk("error"), debug: mk("debug"), child: () => logger };
export default logger;
