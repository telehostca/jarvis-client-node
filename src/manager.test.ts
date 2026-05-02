import { describe, it, expect } from "vitest";
import { JarvisManager } from "./manager.js";

describe("JarvisManager", () => {
  it("builds payload with metrics", async () => {
    const m = new JarvisManager({
      appName: "TestApp",
      metrics: {
        users: async () => 42,
        revenue: async () => 1234.56,
      },
    });

    const payload = await m.buildPayload();

    expect(payload.app).toBe("TestApp");
    expect(payload.status).toBe("healthy");
    expect(payload.metrics.users).toBe(42);
    expect(payload.metrics.revenue).toBe(1234.56);
    expect(payload.alerts).toEqual([]);
  });

  it("isolates failing metric", async () => {
    const m = new JarvisManager({
      metrics: {
        ok: async () => "good",
        fails: async () => {
          throw new Error("boom");
        },
      },
    });

    const payload = await m.buildPayload();

    expect(payload.metrics.ok).toBe("good");
    expect(payload.metrics.fails).toMatchObject({ error: expect.stringContaining("boom") });
  });

  it("critical alert marks status degraded", async () => {
    const m = new JarvisManager({
      alerts: {
        disk: async () => ({ severity: "critical", message: "Disk full" }),
      },
    });

    const payload = await m.buildPayload();

    expect(payload.status).toBe("degraded");
    expect(payload.alerts).toHaveLength(1);
    expect(payload.alerts[0]?.severity).toBe("critical");
  });

  it("null alert is skipped", async () => {
    const m = new JarvisManager({
      alerts: {
        ok: async () => null,
      },
    });

    const payload = await m.buildPayload();

    expect(payload.alerts).toEqual([]);
  });

  it("fluent API works", async () => {
    const m = new JarvisManager()
      .metric("foo", async () => "bar")
      .alert("warn", async () => ({ severity: "warning", message: "test" }))
      .customField("meta", async () => ({ version: "1.0" }));

    const payload = await m.buildPayload();

    expect(payload.metrics.foo).toBe("bar");
    expect(payload.alerts).toHaveLength(1);
    expect(payload.custom.meta).toEqual({ version: "1.0" });
  });

  it("times out long-running metric", async () => {
    const m = new JarvisManager({
      metricTimeoutMs: 100,
      metrics: {
        slow: () => new Promise((resolve) => setTimeout(() => resolve("done"), 500)),
      },
    });

    const payload = await m.buildPayload();

    expect(payload.metrics.slow).toMatchObject({
      error: expect.stringContaining("timed out"),
    });
  });

  it("status is 'down' when all metrics fail", async () => {
    const m = new JarvisManager({
      metrics: {
        a: async () => {
          throw new Error("boom 1");
        },
        b: async () => {
          throw new Error("boom 2");
        },
      },
    });

    const payload = await m.buildPayload();

    expect(payload.status).toBe("down");
  });

  it("status is not 'down' when only some metrics fail", async () => {
    const m = new JarvisManager({
      metrics: {
        ok: async () => 42,
        fails: async () => {
          throw new Error("partial");
        },
      },
    });

    const payload = await m.buildPayload();

    expect(payload.status).toBe("healthy");
  });

  it("status is 'healthy' when no metrics defined", async () => {
    const m = new JarvisManager();

    const payload = await m.buildPayload();

    expect(payload.status).toBe("healthy");
  });

  it("'down' takes priority over critical alert", async () => {
    const m = new JarvisManager({
      metrics: {
        a: async () => {
          throw new Error("all dead");
        },
      },
      alerts: {
        crit: async () => ({ severity: "critical", message: "fire" }),
      },
    });

    const payload = await m.buildPayload();

    expect(payload.status).toBe("down");
  });

  it("alerts preserve declaration order even when run in parallel", async () => {
    const m = new JarvisManager({
      alerts: {
        slow: async () => {
          await new Promise((r) => setTimeout(r, 50));
          return { severity: "warning" as const, message: "slow first" };
        },
        fast: async () => ({ severity: "info" as const, message: "fast second" }),
      },
    });

    const payload = await m.buildPayload();

    expect(payload.alerts).toHaveLength(2);
    expect(payload.alerts[0]?.message).toBe("slow first");
    expect(payload.alerts[1]?.message).toBe("fast second");
  });
});
