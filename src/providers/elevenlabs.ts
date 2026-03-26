import { config } from "../config.js";
import type { TTSProvider, TTSOptions, VoiceInfo } from "../types.js";

const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

export class ElevenLabsTTSProvider implements TTSProvider {
  readonly name = "elevenlabs";
  private apiKey: string;

  constructor() {
    if (!config.elevenlabs.apiKey) {
      throw new Error("ELEVENLABS_API_KEY is not set in environment");
    }
    this.apiKey = config.elevenlabs.apiKey;
  }

  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    const voiceId = options?.voice ?? config.elevenlabs.voiceId;

    const response = await fetch(`${ELEVENLABS_BASE}/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "xi-api-key": this.apiKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_turbo_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.3,
          use_speaker_boost: true,
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`ElevenLabs API error ${response.status}: ${err}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async listVoices(): Promise<VoiceInfo[]> {
    const response = await fetch(`${ELEVENLABS_BASE}/voices`, {
      headers: { "xi-api-key": this.apiKey },
    });

    if (!response.ok) throw new Error("Failed to fetch ElevenLabs voices");

    const data = (await response.json()) as {
      voices: Array<{ voice_id: string; name: string; labels?: Record<string, string> }>;
    };

    return data.voices.map((v) => ({
      id: v.voice_id,
      name: v.name,
      gender: v.labels?.gender,
    }));
  }
}
