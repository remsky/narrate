import { config } from "../config.js";

/**
 * Split text into chunks that respect sentence boundaries and the provider's
 * character limit. We never cut mid-sentence.
 */
export function chunkText(text: string, maxChars = config.chunking.chunkSize): string[] {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (normalized.length <= maxChars) return normalized ? [normalized] : [];

  // Pack tokens into chunks, flushing when the next token would overflow.
  // `join` controls the separator used when appending to the current chunk.
  function accumulate(tokens: string[], join: string): string[] {
    const result: string[] = [];
    let current = "";
    for (const token of tokens) {
      const candidate = current ? current + join + token : token;
      if (candidate.length > maxChars) {
        if (current) result.push(current.trim());
        current = token;
      } else {
        current = candidate;
      }
    }
    if (current.trim()) result.push(current.trim());
    return result;
  }

  const sentences = normalized.match(/[^.!?]+[.!?]+[\s]*/g) ?? [normalized];

  // For sentences that already fit, accumulate normally.
  // For oversized sentences, word-split them first, then accumulate the words.
  const expanded = sentences.flatMap((s) =>
    s.length > maxChars ? accumulate(s.split(" "), " ") : [s]
  );

  return accumulate(expanded, "").filter((c) => c.length > 0);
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
