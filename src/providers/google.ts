import { config } from "../config.js";
import type { TTSProvider, TTSOptions, VoiceInfo } from "../types.js";

export class GoogleTTSProvider implements TTSProvider {
  readonly name = "google";

  async synthesize(text: string, options?: TTSOptions): Promise<Buffer> {
    const { TextToSpeechClient } = await import("@google-cloud/text-to-speech");
    const client = new TextToSpeechClient();

    const [response] = await client.synthesizeSpeech({
      input: { text },
      voice: {
        languageCode: config.google.languageCode,
        name: options?.voice ?? config.google.voiceName,
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: options?.speed ?? 1.0,
        pitch: 0,
        volumeGainDb: 0,
        effectsProfileId: ["headphone-class-device"], // Enhances naturalness
      },
    });

    if (!response.audioContent) {
      throw new Error("Google TTS returned no audio content");
    }

    return Buffer.from(
      response.audioContent instanceof Uint8Array
        ? response.audioContent
        : Buffer.from(response.audioContent as string, "base64")
    );
  }

  async listVoices(): Promise<VoiceInfo[]> {
    const { TextToSpeechClient } = await import("@google-cloud/text-to-speech");
    const client = new TextToSpeechClient();

    const [response] = await client.listVoices({
      languageCode: config.google.languageCode,
    });

    return (response.voices ?? []).map((v) => ({
      id: v.name ?? "",
      name: v.name ?? "",
      gender: v.ssmlGender?.toString(),
      languageCodes: v.languageCodes ?? [],
    }));
  }
}
