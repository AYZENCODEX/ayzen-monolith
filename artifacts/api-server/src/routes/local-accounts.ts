import { Router } from "express";
import { requireAuth, pepDecisionObserver } from "../middlewares/auth";
import { requirePublicAudit } from "../lib/policy/pep/middleware";
import { streamFantasticReceiptPdf } from "../lib/receipt-theme";
import { requireCreditBalance } from "../services/credit-meter";
import {
  requireLocalAccountOwnership, requireLocalAccountCategoryOwnership, requireLocalAccountPointOwnership,
  denyAccountNotFound, denyEmptyPoints,
} from "../vault/security/local-account-ownership";
import { denyNotFound, denyNotFoundOrForbidden, denySilentSuccess } from "../vault/security/deny-responses";
import {
  listLocalAccounts, createLocalAccount, editLocalAccount, setLocalAccountStatus, removeLocalAccount,
  linkLocalAccount, unlinkLocalAccount, listLocalAccountCategories, createLocalAccountCategory,
  removeLocalAccountCategory, getLocalAccount, listLocalAccountPoints, createLocalAccountPoint,
  removeLocalAccountPoint,
} from "../vault/application/local-account/accounts";
import { loadLocalRow, recordLocalDiff, updateLocalField, listLocalFieldHistory, saveLocalFollowers } from "../vault/application/local-account/history";
import {
  createLocalAccountReceipt, revokeLocalAccountReceipt, resolvePublicLocalReceipt, createCategoryReceipt,
  revokeCategoryReceipt, resolvePublicCategoryReceipt, emailCategoryReceipt,
} from "../vault/application/local-account/receipt";

/**
 * Local accounts — HTTP adapter (VLT-GAP-02-B). Every handler only maps the
 * request onto a Vault use-case and sends its `{ status, body }`; persistence,
 * encryption, sync, credit charging and receipt logic live in
 * vault/application/local-account, vault/infrastructure and vault/domain.
 * Route table (paths, order, middleware chains) is unchanged.
 */
const router = Router();

// ─── GET /local-accounts — list user's accounts ───────────────────────────────
// Supports ?category=twitter&linked=false (unlinked only) or ?vaultEntryId=123
router.get("/local-accounts", requireAuth, async (req, res): Promise<void> => {
  const out = await listLocalAccounts(req.user!.userId, { category: req.query.category, linked: req.query.linked, vaultEntryId: req.query.vaultEntryId });
  res.status(out.status).json(out.body);
});

// ─── POST /local-accounts — create account ────────────────────────────────────
router.post("/local-accounts", requireAuth, async (req, res): Promise<void> => {
  const out = await createLocalAccount(req.user!.userId, req.body);
  res.status(out.status).json(out.body);
});

// ─── PUT /local-accounts/:id — update account ────────────────────────────────
router.put("/local-accounts/:id", requireAuth, requireLocalAccountOwnership("local_account.update", denyNotFoundOrForbidden), async (req, res): Promise<void> => {
  const uid = req.user!.userId; const before = await loadLocalRow(uid, Number(req.params.id)).catch(() => null);
  const out = await editLocalAccount(uid, req.params.id, req.body);
  if (out.status >= 200 && out.status < 300) void recordLocalDiff(uid, Number(req.params.id), before, out.body as Record<string, unknown>);
  res.status(out.status).json(out.body);
});

// ─── PATCH /local-accounts/:id/field — change one field (recorded in the history) ───
router.patch("/local-accounts/:id/field", requireAuth, requireLocalAccountOwnership("local_account.field.update", denyNotFoundOrForbidden), async (req, res): Promise<void> => {
  const out = await updateLocalField(req.user!.userId, req.params.id, req.body ?? {});
  res.status(out.status).json(out.body);
});

// ─── GET /local-accounts/:id/field-history — per-field change log (owner only) ───
router.get("/local-accounts/:id/field-history", requireAuth, requireLocalAccountOwnership("local_account.field_history.read", denyNotFound), async (req, res): Promise<void> => {
  const out = await listLocalFieldHistory(req.user!.userId, req.params.id, req.query);
  res.status(out.status).json(out.body);
});

// ─── POST /local-accounts/:id/followers — add / set followers (tracked) ───
router.post("/local-accounts/:id/followers", requireAuth, requireLocalAccountOwnership("local_account.followers.update", denyNotFound), async (req, res): Promise<void> => {
  const out = await saveLocalFollowers(req.user!.userId, req.params.id, req.body ?? {});
  res.status(out.status).json(out.body);
});

// ─── PATCH /local-accounts/:id/status — ban / unban account ─────────────────
router.patch("/local-accounts/:id/status", requireAuth, requireLocalAccountOwnership("local_account.status.update", denyNotFoundOrForbidden), async (req, res): Promise<void> => {
  const out = await setLocalAccountStatus(req.user!.userId, req.params.id, req.body);
  res.status(out.status).json(out.body);
});

// ─── DELETE /local-accounts/:id — delete account ─────────────────────────────
router.delete("/local-accounts/:id", requireAuth, requireLocalAccountOwnership("local_account.delete", denySilentSuccess), async (req, res): Promise<void> => {
  const out = await removeLocalAccount(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// ─── PATCH /local-accounts/:id/link-vault — link to a vault entry ────────────
router.patch("/local-accounts/:id/link-vault", requireAuth, requireLocalAccountOwnership("local_account.link_vault", denyNotFound), async (req, res): Promise<void> => {
  const out = await linkLocalAccount(req.user!.userId, req.params.id, req.body);
  res.status(out.status).json(out.body);
});

// ─── PATCH /local-accounts/:id/unlink-vault — remove vault link ──────────────
router.patch("/local-accounts/:id/unlink-vault", requireAuth, requireLocalAccountOwnership("local_account.unlink_vault", denyNotFound), async (req, res): Promise<void> => {
  const out = await unlinkLocalAccount(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// ─── GET /local-accounts/categories — list categories ────────────────────────
router.get("/local-accounts/categories", requireAuth, async (req, res): Promise<void> => {
  const out = await listLocalAccountCategories(req.user!.userId);
  res.status(out.status).json(out.body);
});

// ─── POST /local-accounts/categories — create category ───────────────────────
router.post("/local-accounts/categories", requireAuth, async (req, res): Promise<void> => {
  const out = await createLocalAccountCategory(req.user!.userId, req.body);
  res.status(out.status).json(out.body);
});

// ─── DELETE /local-accounts/categories/:id — delete category ─────────────────
router.delete("/local-accounts/categories/:id", requireAuth, requireLocalAccountCategoryOwnership("local_account_category.delete"), async (req, res): Promise<void> => {
  const out = await removeLocalAccountCategory(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// ─── GET /local-accounts/:id — fetch single account ──────────────────────────
// Must be registered AFTER all literal sub-paths (/categories, etc.) so Express
// doesn't swallow them as param values.
router.get("/local-accounts/:id", requireAuth, requireLocalAccountOwnership("local_account.read", denyAccountNotFound), requireCreditBalance("sylo.local_account_view", { exemptRoles: ["admin", "operator"] }), async (req, res): Promise<void> => {
  const out = await getLocalAccount(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// ─── GET /local-accounts/:id/points ──────────────────────────────────────────
router.get("/local-accounts/:id/points", requireAuth, requireLocalAccountOwnership("local_account.points.read", denyEmptyPoints), async (req, res): Promise<void> => {
  const out = await listLocalAccountPoints(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// ─── POST /local-accounts/:id/points ─────────────────────────────────────────
router.post("/local-accounts/:id/points", requireAuth, requireLocalAccountOwnership("local_account.points.create", denyAccountNotFound), async (req, res): Promise<void> => {
  const out = await createLocalAccountPoint(req.user!.userId, req.params.id, req.body);
  res.status(out.status).json(out.body);
});

// ─── DELETE /local-accounts/points/:pointId ──────────────────────────────────
router.delete("/local-accounts/points/:pointId", requireAuth, requireLocalAccountPointOwnership("local_account_point.delete"), async (req, res): Promise<void> => {
  const out = await removeLocalAccountPoint(req.user!.userId, req.params.pointId);
  res.status(out.status).json(out.body);
});

// ─── Public receipt link (one shareable, unauthenticated "PnL card" per Local Entity) ──
// POST /local-accounts/:id/receipt — mint (or fetch the existing) public link
router.post("/local-accounts/:id/receipt", requireAuth, requireLocalAccountOwnership("local_account.receipt.create", denyAccountNotFound), async (req, res): Promise<void> => {
  const out = await createLocalAccountReceipt(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// DELETE /local-accounts/:id/receipt — revoke the public link
router.delete("/local-accounts/:id/receipt", requireAuth, requireLocalAccountOwnership("local_account.receipt.revoke", denyAccountNotFound), async (req, res): Promise<void> => {
  const out = await revokeLocalAccountReceipt(req.user!.userId, req.params.id);
  res.status(out.status).json(out.body);
});

// GET /local-accounts/receipt/:token — public, no auth
router.get("/local-accounts/receipt/:token", requirePublicAudit("local_account_receipt.view", { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
  const out = await resolvePublicLocalReceipt(req.params.token);
  res.status(out.status).json(out.body);
});

// GET /local-accounts/receipt/:token/pdf — public, no auth
router.get("/local-accounts/receipt/:token/pdf", requirePublicAudit("local_account_receipt.pdf", { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
  const out = await resolvePublicLocalReceipt(req.params.token, (spec) => streamFantasticReceiptPdf(res, spec));
  if (!out.streamed) res.status(out.status).json(out.body);
});

// ─── Category-wise vault receipt (one aggregate receipt per category) ───────
// POST /local-accounts/category-receipt/:category — mint (or fetch the existing) public link
router.post("/local-accounts/category-receipt/:category", requireAuth, async (req, res): Promise<void> => {
  const out = await createCategoryReceipt(req.user!.userId, req.params.category);
  res.status(out.status).json(out.body);
});

// DELETE /local-accounts/category-receipt/:category — revoke the public link
router.delete("/local-accounts/category-receipt/:category", requireAuth, async (req, res): Promise<void> => {
  const out = await revokeCategoryReceipt(req.user!.userId, req.params.category);
  res.status(out.status).json(out.body);
});

// GET /local-accounts/category-receipt/:token — public, no auth
router.get("/local-accounts/category-receipt/:token", requirePublicAudit("local_account_category_receipt.view", { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
  const out = await resolvePublicCategoryReceipt(req.params.token);
  res.status(out.status).json(out.body);
});

// GET /local-accounts/category-receipt/:token/pdf — public, no auth
router.get("/local-accounts/category-receipt/:token/pdf", requirePublicAudit("local_account_category_receipt.pdf", { onDecision: pepDecisionObserver }), async (req, res): Promise<void> => {
  const out = await resolvePublicCategoryReceipt(req.params.token, (spec) => streamFantasticReceiptPdf(res, spec));
  if (!out.streamed) res.status(out.status).json(out.body);
});

// POST /local-accounts/category-receipt/:category/email — email the receipt link to the requester
router.post("/local-accounts/category-receipt/:category/email", requireAuth, async (req, res): Promise<void> => {
  const out = await emailCategoryReceipt(req.user!.userId, req.params.category);
  res.status(out.status).json(out.body);
});

export default router;
