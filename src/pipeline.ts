import path from "path";
import fs from "fs/promises";
import pLimit from "p-limit";
import { extractPDF } from "./extractors/pdf.js";
import { extractEPUB } from "./extractors/epub.js";
import { cleanTextForAudio, chunkText } from "./utils/chunker.js";
import { mergeAudioChunks } from "./utils/audioMerger.js";
import { jobStore } from "./utils/jobStore.js";
import { getTTSProvider } from "./providers/factory.js";
import type { TTSOptions, OutputFormat } from "./types.js";

export interface ConversionOptions {
  jobId: string;
  filePath: string;
  fileType: "pdf" | "epub";
  outputFormat: OutputFormat;
  ttsOptions?: TTSOptions & { provider?: string };
}

/**
 * Full conversion pipeline. Runs in the background — updates job store
 * throughout so clients can poll progress.
 */
export async function runConversionPipeline(opts: ConversionOptions): Promise<void> {
  const { jobId, filePath, fileType, outputFormat, ttsOptions } = opts;

  const update = (patch: Parameters<typeof jobStore.update>[1]) =>
    jobStore.update(jobId, patch);

  try {
    // ── 1. Extract text ────────────────────────────────────────────────────
    update({ status: "extracting", progress: 5, message: "Extracting text from file…" });

    const extraction =
      fileType === "pdf" ? await extractPDF(filePath) : await extractEPUB(filePath);

    const cleanedText = cleanTextForAudio(extraction.text);

    if (cleanedText.length < 10) {
      throw new Error("Could not extract readable text from the file.");
    }

    // ── 2. Chunk ───────────────────────────────────────────────────────────
    const chunks = chunkText(cleanedText);
    update({
      status: "converting",
      progress: 10,
      message: `Converting ${chunks.length} text chunks to audio…`,
      totalChunks: chunks.length,
      completedChunks: 0,
    });

    // ── 3. TTS synthesis (max 3 concurrent to respect rate limits) ─────────
    const provider = getTTSProvider(ttsOptions?.provider);
    const limit = pLimit(3);
    const chunkBuffers: Buffer[] = new Array(chunks.length);
    let completed = 0;

    await Promise.all(
      chunks.map((chunk, i) =>
        limit(async () => {
          chunkBuffers[i] = await provider.synthesize(chunk, ttsOptions);
          completed++;
          const progress = 10 + Math.round((completed / chunks.length) * 75);
          update({
            progress,
            completedChunks: completed,
            message: `Synthesizing chunk ${completed}/${chunks.length}…`,
          });
        })
      )
    );

    // ── 4. Merge & encode ──────────────────────────────────────────────────
    update({ status: "merging", progress: 87, message: "Merging and encoding audio…" });

    const outputPath = await mergeAudioChunks(chunkBuffers, jobId, outputFormat);

    // ── 5. Done ────────────────────────────────────────────────────────────
    update({
      status: "done",
      progress: 100,
      message: "Conversion complete.",
      outputPath,
      downloadUrl: `/download/${jobId}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    update({ status: "error", message, error: message });
  } finally {
    // Clean up the uploaded input file
    await fs.rm(filePath, { force: true });
  }
}
