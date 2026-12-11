import { Router, type IRouter, type Request, type Response } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { readinessHandler } from "../lib/readiness";

const router: IRouter = Router();

const health = (_req: Request, res: Response): void => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
};

// Respond at both /api and /api/healthz so the platform's liveness probe
// for the registered service path (/api) also returns 200.
// Deliberately dependency-free: liveness must not fail because a dependency is
// down, or the platform restarts every instance during a database incident.
router.get("/", health);
router.get("/healthz", health);

// Readiness: 200 when the process can actually reach Postgres, 503 (with the
// reason) when it cannot. Liveness above stays green, so a database incident
// reads as "not ready" instead of "restart the fleet".
router.get("/readyz", readinessHandler);

export default router;
