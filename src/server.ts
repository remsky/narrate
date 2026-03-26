import Fastify from "fastify";
import multipart from "@fastify/multipart";
import cors from "@fastify/cors";
import { config } from "./config.js";
import { registerRoutes } from "./routes/index.js";
import { jobStore } from "./utils/jobStore.js";

async function bootstrap() {
  const app = Fastify({
    logger: {
      transport: {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "HH:MM:ss" },
      },
    },
  });

  // ── Plugins ──────────────────────────────────────────────────────────────
  await app.register(cors, { origin: true });

  await app.register(multipart, {
    limits: {
      fileSize: 100 * 1024 * 1024, // 100 MB max upload
      files: 1,
    },
  });

  // ── Routes ────────────────────────────────────────────────────────────────
  await registerRoutes(app);

  // ── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = async () => {
    app.log.info("Shutting down…");
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // ── Periodic GC for old jobs ──────────────────────────────────────────────
  setInterval(() => jobStore.gc(), 15 * 60 * 1000);

  // ── Start ─────────────────────────────────────────────────────────────────
  await app.listen({ port: config.server.port, host: config.server.host });
  console.log(`\n🎙️  pdf-epub-to-audio running on http://localhost:${config.server.port}\n`);
}

bootstrap().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
