import fs from "fs/promises";
import type { ExtractionResult } from "../types.js";

export async function extractPDF(filePath: string): Promise<ExtractionResult> {
  // Dynamic import so pdfjs-dist doesn't slow down startup
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const data = await fs.readFile(filePath);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });
  const pdf = await loadingTask.promise;

  const pageCount = pdf.numPages;
  const pageTexts: string[] = [];
  let metadata: { info?: Record<string, unknown> } = {};

  try {
    const meta = await pdf.getMetadata();
    metadata = meta as typeof metadata;
  } catch {
    // metadata is optional
  }

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pageTexts.push(pageText);
  }

  const fullText = pageTexts.join("\n\n");
  const info = metadata?.info ?? {};

  return {
    text: fullText,
    metadata: {
      title: typeof info["Title"] === "string" ? info["Title"] : undefined,
      author: typeof info["Author"] === "string" ? info["Author"] : undefined,
      pageCount,
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
      charCount: fullText.length,
    },
  };
}
