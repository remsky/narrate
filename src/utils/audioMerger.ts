import fs from "fs/promises";
import path from "path";
import { createWriteStream } from "fs";
import ffmpeg from "fluent-ffmpeg";
import { config } from "../config.js";
import type { OutputFormat } from "../types.js";

/**
 * Write chunk buffers to temp files, concatenate with ffmpeg, and output
 * in the requested format.
 */
export async function mergeAudioChunks(
  chunkBuffers: Buffer[],
  jobId: string,
  outputFormat: OutputFormat
): Promise<string> {
  const tempDir = path.join(config.paths.temp, jobId);
  await fs.mkdir(tempDir, { recursive: true });
  await fs.mkdir(config.paths.output, { recursive: true });

  // Write each chunk to a temp file
  const chunkPaths: string[] = [];
  for (let i = 0; i < chunkBuffers.length; i++) {
    const chunkPath = path.join(tempDir, `chunk_${String(i).padStart(5, "0")}.mp3`);
    await fs.writeFile(chunkPath, chunkBuffers[i]);
    chunkPaths.push(chunkPath);
  }

  // Create ffmpeg concat list
  const listPath = path.join(tempDir, "concat.txt");
  const listContent = chunkPaths.map((p) => `file '${p}'`).join("\n");
  await fs.writeFile(listPath, listContent);

  const outputPath = path.join(config.paths.output, `${jobId}.${outputFormat}`);

  await runFfmpeg(listPath, outputPath, outputFormat);

  // Clean up temp dir
  await fs.rm(tempDir, { recursive: true, force: true });

  return outputPath;
}

function runFfmpeg(
  listPath: string,
  outputPath: string,
  format: OutputFormat
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg()
      .input(listPath)
      .inputOptions(["-f", "concat", "-safe", "0"])
      .audioCodec(getCodec(format))
      .audioFrequency(44100);

    if (format === "mp3") {
      cmd.audioBitrate("192k");
    } else if (format === "ogg") {
      cmd.audioQuality(5); // VBR quality 0–10, 5 = ~160kbps
    }

    cmd
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(new Error(`ffmpeg error: ${err.message}`)))
      .run();
  });
}

function getCodec(format: OutputFormat): string {
  switch (format) {
    case "mp3":  return "libmp3lame";
    case "wav":  return "pcm_s16le";
    case "ogg":  return "libvorbis";
  }
}
