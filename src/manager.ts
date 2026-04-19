/**
 * JarvisManager — collects metrics, alerts, and custom data from the host
 * application and produces the standardized Jarvis health payload.
 *
 * Each metric is an async function that returns any JSON-serializable value.
 * Failures in one metric do NOT break the whole response — they're isolated
 * and reported as { error: "..." } in the output.
 */

export type Severity = "info" | "warning" | "critical";

export interface Alert {
  severity: Severity;
  message: string;
}

export type MetricFn = () => unknown | Promise<unknown>;
export type AlertFn = () => Alert | null | Promise<Alert | null>;

export interface JarvisPayload {
  app: string;
  version: string;
  timestamp: string;
  status: "healthy" | "degraded" | "down";
  metrics: Record<string, unknown>;
  alerts: Alert[];
  custom: Record<string, unknown>;
}

export interface JarvisManagerOptions {
  appName?: string;
  appVersion?: string;
  metrics?: Record<string, MetricFn>;
  alerts?: Record<string, AlertFn>;
  custom?: Record<string, MetricFn>;
  metricTimeoutMs?: number;
}

export class JarvisManager {
  private appName: string;
  private appVersion: string;
  private metrics: Record<string, MetricFn>;
  private alerts: Record<string, AlertFn>;
  private custom: Record<string, MetricFn>;
  private timeoutMs: number;

  constructor(opts: JarvisManagerOptions = {}) {
    this.appName = opts.appName ?? "Unknown";
    this.appVersion = opts.appVersion ?? "1.0";
    this.metrics = opts.metrics ?? {};
    this.alerts = opts.alerts ?? {};
    this.custom = opts.custom ?? {};
    this.timeoutMs = opts.metricTimeoutMs ?? 5000;
  }

  metric(name: string, fn: MetricFn): this {
    this.metrics[name] = fn;
    return this;
  }

  alert(name: string, fn: AlertFn): this {
    this.alerts[name] = fn;
    return this;
  }

  customField(name: string, fn: MetricFn): this {
    this.custom[name] = fn;
    return this;
  }

  setAppName(name: string): this {
    this.appName = name;
    return this;
  }

  async buildPayload(): Promise<JarvisPayload> {
    const [metrics, alerts, custom] = await Promise.all([
      this.resolveAll(this.metrics),
      this.resolveAlerts(),
      this.resolveAll(this.custom),
    ]);

    const hasCritical = alerts.some((a) => a.severity === "critical");

    return {
      app: this.appName,
      version: this.appVersion,
      timestamp: new Date().toISOString(),
      status: hasCritical ? "degraded" : "healthy",
      metrics,
      alerts,
      custom,
    };
  }

  private async resolveAll(
    bag: Record<string, MetricFn>
  ): Promise<Record<string, unknown>> {
    const entries = Object.entries(bag);
    const results = await Promise.all(
      entries.map(async ([key, fn]) => {
        try {
          const value = await this.withTimeout(fn(), this.timeoutMs);
          return [key, value] as const;
        } catch (e) {
          return [key, { error: this.truncate((e as Error).message) }] as const;
        }
      })
    );
    return Object.fromEntries(results);
  }

  private async resolveAlerts(): Promise<Alert[]> {
    const entries = Object.entries(this.alerts);
    const out: Alert[] = [];
    for (const [key, fn] of entries) {
      try {
        const result = await this.withTimeout(fn(), this.timeoutMs);
        if (result && typeof result === "object" && "severity" in result && "message" in result) {
          out.push({
            severity: (result as Alert).severity,
            message: String((result as Alert).message),
          });
        }
      } catch (e) {
        out.push({
          severity: "warning",
          message: `Alert '${key}' failed: ${this.truncate((e as Error).message)}`,
        });
      }
    }
    return out;
  }

  private async withTimeout<T>(p: T | Promise<T>, ms: number): Promise<T> {
    if (!(p instanceof Promise)) return p;
    return Promise.race([
      p,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`Metric timed out after ${ms}ms`)), ms)
      ),
    ]);
  }

  private truncate(s: string, max = 200): string {
    return s.length > max ? s.slice(0, max) + "…" : s;
  }
}
