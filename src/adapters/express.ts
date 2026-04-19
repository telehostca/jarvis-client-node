/**
 * Express middleware adapter for Jarvis.
 *
 * Usage:
 *   import express from 'express';
 *   import { jarvisHealth } from '@telehost/jarvis-client/express';
 *
 *   const app = express();
 *   app.get('/jarvis/health', jarvisHealth({
 *     token: process.env.JARVIS_TOKEN!,
 *     appName: 'my-app',
 *     metrics: {
 *       users_active: async () => User.count(),
 *     },
 *   }));
 */

import { JarvisManager, type JarvisManagerOptions } from "../manager.js";
import { extractAndValidateToken } from "../auth.js";

type Req = {
  headers: Record<string, string | string[] | undefined>;
};

type Res = {
  status(code: number): Res;
  json(body: unknown): Res;
  setHeader(name: string, value: string): Res;
};

export interface JarvisHealthOptions extends JarvisManagerOptions {
  token: string;
}

export function jarvisHealth(opts: JarvisHealthOptions) {
  const manager = new JarvisManager(opts);

  return async (req: Req, res: Res): Promise<void> => {
    if (!opts.token) {
      res.status(503).json({
        error: "jarvis_not_configured",
        message: "Token not set when calling jarvisHealth()",
      });
      return;
    }

    const authHeader = normalize(req.headers.authorization);
    const altHeader = normalize(req.headers["x-jarvis-token"]);
    const auth = extractAndValidateToken(authHeader, altHeader, opts.token);

    if (!auth.present || !auth.valid) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }

    try {
      const payload = await manager.buildPayload();
      const status = payload.status === "down" ? 503 : 200;
      res.status(status).json(payload);
    } catch (e) {
      res.status(500).json({
        error: "internal_error",
        message: (e as Error).message.slice(0, 200),
      });
    }
  };
}

function normalize(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}
