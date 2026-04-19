/**
 * Fastify plugin adapter for Jarvis.
 *
 * Usage:
 *   import Fastify from 'fastify';
 *   import { jarvisPlugin } from '@telehost/jarvis-client/fastify';
 *
 *   const app = Fastify();
 *   app.register(jarvisPlugin, {
 *     token: process.env.JARVIS_TOKEN!,
 *     appName: 'my-app',
 *     path: '/jarvis/health', // optional, default
 *     metrics: {
 *       users_active: async () => User.count(),
 *     },
 *   });
 */

import { JarvisManager, type JarvisManagerOptions } from "../manager.js";
import { extractAndValidateToken } from "../auth.js";

// We only need structural types from Fastify to avoid a peer dependency.
interface FastifyInstance {
  get(path: string, handler: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>): unknown;
}
interface FastifyRequest {
  headers: Record<string, string | string[] | undefined>;
}
interface FastifyReply {
  code(code: number): FastifyReply;
  send(body: unknown): FastifyReply;
}

export interface JarvisPluginOptions extends JarvisManagerOptions {
  token: string;
  path?: string;
}

export async function jarvisPlugin(app: FastifyInstance, opts: JarvisPluginOptions) {
  const manager = new JarvisManager(opts);
  const path = opts.path ?? "/jarvis/health";

  app.get(path, async (req, reply) => {
    if (!opts.token) {
      return reply.code(503).send({
        error: "jarvis_not_configured",
        message: "Token not set when registering jarvisPlugin",
      });
    }

    const authHeader = normalize(req.headers.authorization);
    const altHeader = normalize(req.headers["x-jarvis-token"]);
    const auth = extractAndValidateToken(authHeader, altHeader, opts.token);

    if (!auth.present || !auth.valid) {
      return reply.code(401).send({ error: "unauthorized" });
    }

    try {
      const payload = await manager.buildPayload();
      const status = payload.status === "down" ? 503 : 200;
      return reply.code(status).send(payload);
    } catch (e) {
      return reply.code(500).send({
        error: "internal_error",
        message: (e as Error).message.slice(0, 200),
      });
    }
  });
}

function normalize(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}
