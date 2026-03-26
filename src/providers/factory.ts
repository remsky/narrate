import { config } from "../config.js";
import type { TTSProvider } from "../types.js";

let cachedProvider: TTSProvider | null = null;

export function getTTSProvider(providerName?: string): TTSProvider {
  const name = providerName ?? config.tts.provider;

  // Allow per-request overrides without caching
  if (providerName && providerName !== config.tts.provider) {
    return createProvider(name);
  }

  if (!cachedProvider) {
    cachedProvider = createProvider(name);
  }
  return cachedProvider;
}

function createProvider(name: string): TTSProvider {
  switch (name) {
    case "openai": {
      const { OpenAITTSProvider } = require("../providers/openai.js");
      return new OpenAITTSProvider();
    }
    case "elevenlabs": {
      const { ElevenLabsTTSProvider } = require("../providers/elevenlabs.js");
      return new ElevenLabsTTSProvider();
    }
    case "google": {
      const { GoogleTTSProvider } = require("../providers/google.js");
      return new GoogleTTSProvider();
    }
    default:
      throw new Error(
        `Unknown TTS provider: "${name}". Valid options: openai | elevenlabs | google`
      );
  }
}
