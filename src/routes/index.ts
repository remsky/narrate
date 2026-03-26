import type { FastifyInstance } from "fastify";
import fs from "fs/promises";
import { createReadStream } from "fs";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { jobStore } from "../utils/jobStore.js";
import { runConversionPipeline } from "../pipeline.js";
import { getTTSProvider } from "../providers/factory.js";
import { config } from "../config.js";
import type { OutputFormat } from "../types.js";

const OUTPUT_FORMATS: OutputFormat[] = ["mp3", "wav", "ogg"];

const ConvertQuerySchema = z.object({
  format: z.enum(["mp3", "wav", "ogg"]).default("mp3"),
  voice: z.string().optional(),
  speed: z.coerce.number().min(0.25).max(4).default(1.0),
  provider: z.enum(["openai", "elevenlabs", "google", "kokoro"]).optional(),
});

export async function registerRoutes(app: FastifyInstance) {
  // ── POST /convert ─────────────────────────────────────────────────────────
  app.post("/convert", async (request, reply) => {
    const parts = request.parts();
    let filePath: string | undefined;
    let fileType: "pdf" | "epub" | undefined;
    let queryParams: z.infer<typeof ConvertQuerySchema> = {
      format: "mp3",
      speed: 1.0,
    };

    // Parse multipart: file + optional field overrides
    const fieldValues: Record<string, string> = {};

    for await (const part of parts) {
      if (part.type === "file") {
        const ext = path.extname(part.filename ?? "").toLowerCase();
        if (ext !== ".pdf" && ext !== ".epub") {
          return reply.code(400).send({ error: "Only .pdf and .epub files are supported." });
        }
        fileType = ext.slice(1) as "pdf" | "epub";

        const jobTempId = uuidv4();
        const tempPath = path.join(config.paths.temp, `upload_${jobTempId}${ext}`);
        await fs.mkdir(config.paths.temp, { recursive: true });

        const chunks: Buffer[] = [];
        for await (const chunk of part.file) {
          chunks.push(chunk);
        }
        await fs.writeFile(tempPath, Buffer.concat(chunks));
        filePath = tempPath;
      } else if (part.type === "field") {
        fieldValues[part.fieldname] = String(part.value);
      }
    }

    if (!filePath || !fileType) {
      return reply.code(400).send({ error: "No file uploaded." });
    }

    // Merge query string + form fields
    const rawParams = { ...(request.query as object), ...fieldValues };
    const parsed = ConvertQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    queryParams = parsed.data;

    // Create job
    const jobId = uuidv4();
    jobStore.set({
      id: jobId,
      status: "queued",
      progress: 0,
      message: "Queued",
      inputFile: filePath,
      inputType: fileType,
      outputFormat: queryParams.format,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Fire and forget — client polls /jobs/:id
    runConversionPipeline({
      jobId,
      filePath,
      fileType,
      outputFormat: queryParams.format,
      ttsOptions: {
        voice: queryParams.voice,
        speed: queryParams.speed,
        format: queryParams.format,
        provider: queryParams.provider,
      },
    }).catch(console.error);

    return reply.code(202).send({
      jobId,
      status: "queued",
      message: "Conversion started. Poll /jobs/:jobId for status.",
      statusUrl: `/jobs/${jobId}`,
      downloadUrl: `/download/${jobId}`,
    });
  });

  // ── GET /jobs/:jobId ──────────────────────────────────────────────────────
  app.get<{ Params: { jobId: string } }>("/jobs/:jobId", async (request, reply) => {
    const job = jobStore.get(request.params.jobId);
    if (!job) return reply.code(404).send({ error: "Job not found." });

    return {
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      message: job.message,
      downloadUrl: job.status === "done" ? job.downloadUrl : undefined,
      error: job.error,
      totalChunks: job.totalChunks,
      completedChunks: job.completedChunks,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  });

  // ── GET /jobs ─────────────────────────────────────────────────────────────
  app.get("/jobs", async (_request, reply) => {
    const jobs = jobStore.list().map((j) => ({
      jobId: j.id,
      status: j.status,
      progress: j.progress,
      inputType: j.inputType,
      outputFormat: j.outputFormat,
      createdAt: j.createdAt,
    }));
    return { jobs };
  });

  // ── GET /download/:jobId ──────────────────────────────────────────────────
  app.get<{ Params: { jobId: string } }>("/download/:jobId", async (request, reply) => {
    const job = jobStore.get(request.params.jobId);
    if (!job) return reply.code(404).send({ error: "Job not found." });
    if (job.status !== "done" || !job.outputPath) {
      return reply.code(409).send({ error: `Job is not ready. Status: ${job.status}` });
    }

    const mimeMap: Record<OutputFormat, string> = {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      ogg: "audio/ogg",
    };

    const filename = path.basename(job.outputPath);
    reply
      .header("Content-Type", mimeMap[job.outputFormat])
      .header("Content-Disposition", `attachment; filename="${filename}"`);

    const stream = createReadStream(job.outputPath);
    return reply.send(stream);
  });

  // ── GET /voices ───────────────────────────────────────────────────────────
  app.get("/voices", async (request, reply) => {
    const { provider } = request.query as { provider?: string };
    try {
      const tts = getTTSProvider(provider);
      const voices = await tts.listVoices();
      return { provider: tts.name, voices };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({ error: message });
    }
  });

  // ── GET /formats ──────────────────────────────────────────────────────────
  app.get("/formats", async () => ({
    formats: OUTPUT_FORMATS,
    providers: ["openai", "elevenlabs", "google", "kokoro"],
    currentProvider: config.tts.provider,
  }));

  // ── GET /health/kokoro ────────────────────────────────────────────────────
  app.get("/health/kokoro", async (_request, reply) => {
    const { KokoroTTSProvider } = await import("../providers/kokoro.js");
    const kokoro = new KokoroTTSProvider();
    const result = await kokoro.healthCheck();
    return reply
      .code(result.ok ? 200 : 503)
      .send({ ...result, baseUrl: config.kokoro.baseUrl });
  });

  // ── GET /health ───────────────────────────────────────────────────────────
  app.get("/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));
}