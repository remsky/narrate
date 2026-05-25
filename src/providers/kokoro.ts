import { config } from "../config.js";
import type { TTSProvider, TTSOptions, VoiceInfo } from "../types.js";

/**
 * Kokoro local TTS provider.
 *
 * Expects a running kokoro-fastapi server (OpenAI-compatible /v1 API).
 * Default base URL: http://localhost:8880
 *
 * Setup:
 *   pip install kokoro-fastapi
 *   python -m kokoro_fastapi
 *
 * Or via Docker:
 *   docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest
 *   docker run --gpus all -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-gpu:latest
 */

// Kokoro built-in voices
const KOKORO_VOICES: VoiceInfo[] = [
  { id: "af",        name: "Default (American Female)",  gender: "female", languageCodes: ["en-us"] },
  { id: "af_bella",  name: "Bella (American Female)",    gender: "female", languageCodes: ["en-us"] },
  { id: "af_nicole", name: "Nicole (American Female)",   gender: "female", languageCodes: ["en-us"] },
  { id: "af_sarah",  name: "Sarah (American Female)",    gender: "female", languageCodes: ["en-us"] },
  { id: "af_sky",    name: "Sky (American Female)",      gender: "female", languageCodes: ["en-us"] },
  { id: "am_adam",   name: "Adam (American Male)",       gender: "male",   languageCodes: ["en-us"] },
  { id: "am_michael",name: "Michael (American Male)",    gender: "male",   languageCodes: ["en-us"] },
  { id: "bf_emma",   name: "Emma (British Female)",      gender: "female", languageCodes: ["en-gb"] },
  { id: "bf_isabella",name:"Isabella (British Female)",  gender: "female", languageCodes: ["en-gb"] },
  { id: "bm_george", name: "George (British Male)",      gender: "male",   languageCodes: ["en-gb"] },
  { id: "bm_lewis",  name: "Lewis (British Male)",       gender: "male",   languageCodes: ["en-gb"] },
];

export class KokoroTTSProvider implements TTSProvider {
  readonly name = "kokoro";
  private baseUrl: string;

  constructor() {
    this.baseUrl = config.kokoro.baseUrl.replace(/\/$/, "");
  }

  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    const voice = options?.voice ?? config.kokoro.voice;
    const speed = Math.min(2.0, Math.max(0.5, options?.speed ?? 1.0));

    // kokoro-fastapi exposes an OpenAI-compatible /v1/audio/speech endpoint
    const response = await fetch(`${this.baseUrl}/v1/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "kokoro",        // kokoro-fastapi ignores this but requires it
        input: text,
        voice,
        speed,
        response_format: "mp3", // wav | mp3 | opus | flac
      }),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => response.statusText);
      throw new Error(
        `Kokoro API error ${response.status}: ${err}\n` +
        `Is the kokoro-fastapi server running at ${this.baseUrl}?`
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async listVoices(): Promise<VoiceInfo[]> {
    // Try the server's /v1/models endpoint first; fall back to built-in list
    try {
      const response = await fetch(`${this.baseUrl}/v1/audio/voices`, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        // Kokoro-FastAPI v0.4.0+ returns [{id, name}]; older versions returned strings.
        const data = (await response.json()) as {
          voices?: Array<string | { id?: string; name?: string }>;
        };
        if (Array.isArray(data.voices)) {
          return data.voices.map((entry) => {
            const id = typeof entry === "string" ? entry : (entry.id ?? entry.name ?? "");
            const name = typeof entry === "string" ? entry : (entry.name ?? id);
            const known = KOKORO_VOICES.find((v) => v.id === id);
            return known ?? { id, name };
          });
        }
      }
    } catch {
      // Server unreachable — return static list so the API doesn't error
    }
    return KOKORO_VOICES;
  }

  /** Ping the server to verify it's reachable before starting a job */
  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return { ok: true, message: "Kokoro server is reachable." };
      return { ok: false, message: `Server responded with status ${response.status}.` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        message: `Cannot reach Kokoro at ${this.baseUrl}: ${msg}`,
      };
    }
  }
}