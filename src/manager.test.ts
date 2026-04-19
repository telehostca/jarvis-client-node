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
});
