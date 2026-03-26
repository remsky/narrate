import "dotenv/config";
import path from "path";

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required environment variable: ${key}`);
  return val;
}

function getEnv(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

export const config = {
  server: {
    port: parseInt(getEnv("PORT", "3000"), 10),
    host: getEnv("HOST", "0.0.0.0"),
  },

  tts: {
    provider: getEnv("TTS_PROVIDER", "openai") as "openai" | "elevenlabs" | "google" | "kokoro",
  },

  kokoro: {
    baseUrl: getEnv("KOKORO_BASE_URL", "http://localhost:8880"),
    // Default voice — see full list in providers/kokoro.ts
    voice: getEnv("KOKORO_VOICE", "af_bella"),
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY ?? "",
    model: getEnv("OPENAI_TTS_MODEL", "tts-1-hd") as "tts-1" | "tts-1-hd",
    voice: getEnv("OPENAI_TTS_VOICE", "nova"),
  },

  elevenlabs: {
    apiKey: process.env.ELEVENLABS_API_KEY ?? "",
    voiceId: getEnv("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM"),
  },

  google: {
    languageCode: getEnv("GOOGLE_TTS_LANGUAGE_CODE", "en-US"),
    voiceName: getEnv("GOOGLE_TTS_VOICE_NAME", "en-US-Neural2-F"),
  },

  paths: {
    output: path.resolve(getEnv("OUTPUT_DIR", "./output")),
    temp: path.resolve(getEnv("TEMP_DIR", "./temp")),
  },

  chunking: {
    chunkSize: parseInt(getEnv("CHUNK_SIZE", "3800"), 10),
  },
} as const;