import { createDomainCommandAdapter, type DomainCommandAdapterOptions, type TelegramCommandAdapter } from "../telegram-command-adapter";
import { resolveIdentityFor, issueToken } from "./identity";
import { createSyloAdapter } from "./sylo";

const adapter = (botKey: string, extra: Partial<DomainCommandAdapterOptions> = {}) =>
  createDomainCommandAdapter({ botKey, resolveIdentity: resolveIdentityFor(botKey), issueToken, ...extra });

export const TELEGRAM_ADAPTERS: Readonly<Record<string, TelegramCommandAdapter>> = Object.freeze({
  warde: adapter("warde"),
  verve: adapter("verve"),
  ryft: adapter("ryft"),
  fyra: adapter("fyra"),
  sylo: createSyloAdapter(adapter("sylo")),
  skarn: adapter("skarn"),
  zynth: adapter("zynth"),
  wisp: adapter("wisp"),
  admin: adapter("admin", { adminOwnerId: process.env.TELEGRAM_ADMIN_OWNER_ID }),
});
