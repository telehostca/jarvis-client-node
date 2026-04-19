/**
 * Hono route handler for Jarvis.
 *
 * Usage:
 *   import { Hono } from 'hono';
 *   import { jarvisHandler } from '@telehost/jarvis-client/hono';
 *
 *   const app = new Hono();
 *   app.get('/jarvis/health', jarvisHandler({
 *     token: Bun.env.JARVIS_TOKEN ?? process.env.JARVIS_TOKEN!,
 *     appName: 'my-app',
 *     metrics: {
 *       users_active: async () => User.count(),
 *     },
 *   }));
 */

import { JarvisManager, type JarvisManagerOptions } from "../manager.js";
import { extractAndValidateToken } from "../auth.js";

// Minimal Hono context shape — avoids peer dependency.
interface HonoContext {
  req: {
    header(name: string): string | undefined;
  };
  json(body: unknown, status?: number): Response;
}

export interface JarvisHandlerOptions extends JarvisManagerOptions {
  token: string;
}

export function jarvisHandler(opts: JarvisHandlerOptions) {
  const manager = new JarvisManager(opts);

  return async (c: HonoContext): Promise<Response> => {
    if (!opts.token) {
      return c.json(
        {
          error: "jarvis_not_configured",
          message: "Token not set when calling jarvisHandler()",
        },
        503
      );
    }

    const authHeader = c.req.header("Authorization");
    const altHeader = c.req.header("X-Jarvis-Token");
    const auth = extractAndValidateToken(authHeader, altHeader, opts.token);

    if (!auth.present || !auth.valid) {
      return c.json({ error: "unauthorized" }, 401);
    }

    try {
      const payload = await manager.buildPayload();
      const status = payload.status === "down" ? 503 : 200;
      return c.json(payload, status);
    } catch (e) {
      return c.json(
        {
          error: "internal_error",
          message: (e as Error).message.slice(0, 200),
        },
        500
      );
    }
  };
}
