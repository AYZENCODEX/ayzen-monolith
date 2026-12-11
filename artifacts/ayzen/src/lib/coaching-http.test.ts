import test from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { boundedFetch, CoachingRequestTimeoutError } from "./coaching-http";

/**
 * Real sockets, not mocks: the failure mode being fixed is "the server accepted
 * the connection and then went quiet", which only a real socket reproduces.
 */
async function withStalledServer(run: (url: string) => Promise<void>): Promise<void> {
  const sockets = new Set<import("node:net").Socket>();
  const server: Server = createServer((_req, _res) => {
    // Accept, send nothing, never end: exactly what a wedged API looks like.
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}/slow`);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("baseline: a bare fetch on a stalled response never settles", async () => {
  await withStalledServer(async (url) => {
    let settled = false;
    const plain = fetch(url).then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(settled, false, "plain fetch should still be pending (this is the bug)");
    void plain.catch(() => {});
  });
});

test("boundedFetch turns that stall into a typed timeout at the deadline", async () => {
  await withStalledServer(async (url) => {
    const started = Date.now();
    await assert.rejects(
      boundedFetch(url, { method: "GET" }, { timeoutMs: 150, retries: 0 }),
      (err: unknown) => {
        assert.ok(err instanceof CoachingRequestTimeoutError);
        assert.equal((err as CoachingRequestTimeoutError).code, "request_timeout");
        return true;
      },
    );
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 1000, `expected <1000ms, got ${elapsed}ms`);
    assert.ok(elapsed >= 140, `expected the deadline to be respected, got ${elapsed}ms`);
    console.log(`    measured: stalled GET aborted after ${elapsed}ms (deadline 150ms; baseline = never)`);
  });
});

test("reads retry once on a network error, writes never retry", async () => {
  let calls = 0;
  const flaky = (async () => {
    calls += 1;
    if (calls === 1) throw new TypeError("fetch failed");
    return new Response("{}", { status: 200 });
  }) as unknown as typeof fetch;
  const ok = await boundedFetch("http://x/reads", { method: "GET" }, { fetchImpl: flaky, retryDelayMs: 1 });
  assert.equal(ok.status, 200);
  assert.equal(calls, 2, "GET should have been retried exactly once");

  calls = 0;
  await assert.rejects(
    boundedFetch("http://x/writes", { method: "POST", body: "{}" }, { fetchImpl: flaky, retryDelayMs: 1 }),
  );
  assert.equal(calls, 1, "POST must never be retried");
});

test("caller cancellation aborts immediately and is not retried or rewrapped", async () => {
  let calls = 0;
  const controller = new AbortController();
  const hanging = (async (_url: string, init?: RequestInit) => {
    calls += 1;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
  }) as unknown as typeof fetch;
  setTimeout(() => controller.abort(), 20);
  const started = Date.now();
  await assert.rejects(
    boundedFetch("http://x/cancel", { method: "GET", signal: controller.signal }, { fetchImpl: hanging, timeoutMs: 5_000 }),
    (err: unknown) => {
      assert.equal((err as { name?: string }).name, "AbortError");
      return true;
    },
  );
  assert.ok(Date.now() - started < 500, "cancellation must not wait for the deadline");
  assert.equal(calls, 1, "a cancelled request must not be retried");
});
