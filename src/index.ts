/**
 * @telehost/jarvis-client
 *
 * Expose your Node.js app to Jarvis — the autonomous monitoring agent that
 * watches your infrastructure and alerts you via WhatsApp when things go wrong.
 *
 * Quick start (generic / any framework):
 *
 *   import { JarvisManager } from '@telehost/jarvis-client';
 *
 *   const jarvis = new JarvisManager({
 *     appName: 'my-app',
 *     metrics: {
 *       users_active: async () => User.count(),
 *       revenue_today: async () => Order.sumToday(),
 *     },
 *   });
 *
 *   // In your HTTP handler for /jarvis/health:
 *   const payload = await jarvis.buildPayload();
 *   res.json(payload);
 *
 * Framework-specific adapters:
 *   - @telehost/jarvis-client/express
 *   - @telehost/jarvis-client/fastify
 *   - @telehost/jarvis-client/hono
 */

export { JarvisManager } from "./manager.js";
export type {
  JarvisPayload,
  JarvisManagerOptions,
  Alert,
  Severity,
  MetricFn,
  AlertFn,
} from "./manager.js";
export { extractAndValidateToken } from "./auth.js";
