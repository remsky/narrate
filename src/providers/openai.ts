import OpenAI from "openai";
import { config } from "../config.js";
import type { TTSProvider, TTSOptions, VoiceInfo } from "../types.js";

const OPENAI_VOICES = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"] as const;
type OpenAIVoice = (typeof OPENAI_VOICES)[number];

export class OpenAITTSProvider implements TTSProvider {
  readonly name = "openai";
  private client: OpenAI;

  constructor() {
    if (!config.openai.apiKey) {
      throw new Error("OPENAI_API_KEY is not set in environment");
    }
    this.client = new OpenAI({ apiKey: config.openai.apiKey });
  }

  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    const voice = (options?.voice ?? config.openai.voice) as OpenAIVoice;
    const validVoice = OPENAI_VOICES.includes(voice) ? voice : "nova";

    // OpenAI TTS only supports mp3/opus/aac/flac natively.
    // We request mp3 always and let ffmpeg handle format conversion downstream.
    const response = await this.client.audio.speech.create({
      model: config.openai.model,
      voice: validVoice,
      input: text,
      response_format: "mp3",
      speed: Math.min(4.0, Math.max(0.25, options?.speed ?? 1.0)),
    });

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async listVoices(): Promise<VoiceInfo[]> {
    return OPENAI_VOICES.map((v) => ({
      id: v,
      name: v.charAt(0).toUpperCase() + v.slice(1),
      languageCodes: ["en"],
    }));
  }
}
