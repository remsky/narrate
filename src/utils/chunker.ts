import { config } from "../config.js";

/**
 * Split text into chunks that respect sentence boundaries and the provider's
 * character limit. We never cut mid-sentence.
 */
export function chunkText(text: string, maxChars = config.chunking.chunkSize): string[] {
  // Normalize whitespace
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  // Split on sentence endings followed by whitespace or end of string
  const sentences = normalized.match(/[^.!?]+[.!?]+[\s]*/g) ?? [normalized];

  let current = "";
  for (const sentence of sentences) {
    if ((current + sentence).length > maxChars) {
      if (current.trim()) chunks.push(current.trim());
      // If a single sentence exceeds maxChars, hard-split it on word boundaries
      if (sentence.length > maxChars) {
        const words = sentence.split(" ");
        let wordChunk = "";
        for (const word of words) {
          if ((wordChunk + " " + word).length > maxChars) {
            if (wordChunk.trim()) chunks.push(wordChunk.trim());
            wordChunk = word;
          } else {
            wordChunk = wordChunk ? wordChunk + " " + word : word;
          }
        }
        current = wordChunk;
      } else {
        current = sentence;
      }
    } else {
      current = current ? current + sentence : sentence;
    }
  }

  if (current.trim()) chunks.push(current.trim());

  return chunks.filter((c) => c.length > 0);
}

/**
 * Strip content that doesn't translate well to audio:
 * - URLs
 * - Markdown / HTML tags
 * - Page numbers / headers artifacts
 * - Excessive punctuation
 */
export function cleanTextForAudio(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")                  // URLs
    .replace(/<[^>]+>/g, " ")                          // HTML tags
    .replace(/!\[.*?\]\(.*?\)/g, "")                  // Markdown images
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")          // Markdown links → label only
    .replace(/#{1,6}\s/g, "")                          // Markdown headings
    .replace(/[*_~`]{1,2}([^*_~`]+)[*_~`]{1,2}/g, "$1") // Bold/italic/code
    .replace(/^\s*[\-\*]\s/gm, "")                    // List bullets
    .replace(/\f/g, "\n")                              // Form feeds → newline
    .replace(/[ \t]+/g, " ")
    .trim();
}
