// ─── Job Status ──────────────────────────────────────────────────────────────

export type JobStatus = "queued" | "extracting" | "converting" | "merging" | "done" | "error";

export type OutputFormat = "mp3" | "wav" | "ogg";

export interface Job {
  id: string;
  status: JobStatus;
  progress: number;        // 0–100
  message: string;
  inputFile: string;
  inputType: "pdf" | "epub";
  outputFormat: OutputFormat;
  outputPath?: string;
  downloadUrl?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  totalChunks?: number;
  completedChunks?: number;
}

// ─── TTS Provider Interface ───────────────────────────────────────────────────

export interface TTSOptions {
  voice?: string;
  speed?: number;       // 0.25–4.0 (provider-specific range)
  format?: OutputFormat;
}

export interface TTSProvider {
  name: string;
  /** Convert a single text chunk to an audio Buffer */
  synthesize(text: string, options?: TTSOptions): Promise<Buffer>;
  /** List available voices */
  listVoices(): Promise<VoiceInfo[]>;
}

export interface VoiceInfo {
  id: string;
  name: string;
  gender?: string;
  languageCodes?: string[];
}

// ─── Text Extraction ──────────────────────────────────────────────────────────

export interface ExtractionResult {
  text: string;
  chapters?: Chapter[];
  metadata: DocumentMetadata;
}

export interface Chapter {
  title: string;
  text: string;
  order: number;
}

export interface DocumentMetadata {
  title?: string;
  author?: string;
  pageCount?: number;
  wordCount: number;
  charCount: number;
}

// ─── API Schemas ─────────────────────────────────────────────────────────────

export interface ConvertRequestQuery {
  format?: OutputFormat;
  voice?: string;
  speed?: number;
  provider?: string;
}

export interface JobResponse {
  jobId: string;
  status: JobStatus;
  progress: number;
  message: string;
  downloadUrl?: string;
  error?: string;
  metadata?: DocumentMetadata;
}
