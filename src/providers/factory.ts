import { config } from "../config.js";
import type { TTSProvider } from "../types.js";
import { OpenAITTSProvider } from "./openai.js";
import { ElevenLabsTTSProvider } from "./elevenlabs.js";
import { GoogleTTSProvider } from "./google.js";
import { KokoroTTSProvider } from "./kokoro.js";

export type ProviderName = "openai" | "elevenlabs" | "google" | "kokoro";

let cachedProvider: TTSProvider | null = null;

export function getTTSProvider(providerName?: string): TTSProvider {
  const name = (providerName ?? config.tts.provider) as ProviderName;

  // Per-request overrides bypass the cache
  if (providerName && providerName !== config.tts.provider) {
    return createProvider(name);
  }

  if (!cachedProvider) {
    cachedProvider = createProvider(name);
  }
  return cachedProvider;
}

function createProvider(name: ProviderName): TTSProvider {
  switch (name) {
    case "openai":      return new OpenAITTSProvider();
    case "elevenlabs":  return new ElevenLabsTTSProvider();
    case "google":      return new GoogleTTSProvider();
    case "kokoro":      return new KokoroTTSProvider();
    default:
      throw new Error(
        `Unknown TTS provider: "${name}". Valid options: openai | elevenlabs | google | kokoro`
      );
  }
}