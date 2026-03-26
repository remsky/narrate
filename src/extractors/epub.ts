import type { ExtractionResult, Chapter } from "../types.js";

/**
 * Extract text from an EPUB file, preserving chapter structure.
 * epub2 uses callbacks so we promisify the flow manually.
 */
export async function extractEPUB(filePath: string): Promise<ExtractionResult> {
  const { default: EPub } = await import("epub2");

  const epub = new EPub(filePath);

  await new Promise<void>((resolve, reject) => {
    epub.on("end", resolve);
    epub.on("error", reject);
    epub.parse();
  });

  const chapters: Chapter[] = [];

  // epub.flow is the ordered chapter list
  for (let i = 0; i < epub.flow.length; i++) {
    const flowItem = epub.flow[i];
    if (!flowItem?.id) continue;

    try {
      const chapterText = await new Promise<string>((resolve, reject) => {
        epub.getChapter(flowItem.id, (err: Error | null, text: string) => {
          if (err) reject(err);
          else resolve(text ?? "");
        });
      });

      // Strip HTML tags from chapter content
      const plainText = chapterText
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s{2,}/g, " ")
        .trim();

      if (plainText.length > 50) {
        chapters.push({
          title: flowItem.title ?? `Chapter ${i + 1}`,
          text: plainText,
          order: i,
        });
      }
    } catch {
      // Skip unreadable chapters silently
    }
  }

  const fullText = chapters.map((c) => c.text).join("\n\n");

  return {
    text: fullText,
    chapters,
    metadata: {
      title: epub.metadata?.title,
      author: epub.metadata?.creator,
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
      charCount: fullText.length,
    },
  };
}
