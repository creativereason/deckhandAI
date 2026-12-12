// Server-only: pulls plain text out of an uploaded resume (PDF, Word or text file).
export const MAX_RESUME_BYTES = 4 * 1024 * 1024;
export const MAX_RESUME_CHARS = 40_000;

export type ResumeKind = "pdf" | "docx" | "text";

export interface ResumeFile { name: string; type: string; bytes: Uint8Array }

export function resumeKind(name: string, type: string): ResumeKind | null {
  const lower = name.toLowerCase();
  if (type === "application/pdf" || lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".docx") || type.includes("wordprocessingml")) return "docx";
  if (type.startsWith("text/") || /\.(txt|md)$/.test(lower)) return "text";
  return null;
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
  return text;
}

async function docxText(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return value;
}

/** Collapses runs of spaces but keeps line breaks, which carry a resume's structure. */
export function tidyResumeText(raw: string): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim());
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_RESUME_CHARS);
}

async function rawText(kind: ResumeKind, bytes: Uint8Array): Promise<string> {
  try {
    if (kind === "pdf") return await pdfText(bytes);
    if (kind === "docx") return await docxText(bytes);
    return new TextDecoder().decode(bytes);
  } catch {
    throw new Error("That file couldn't be opened. Try saving it again as a PDF, or paste the text instead.");
  }
}

export async function extractResumeText(file: ResumeFile): Promise<string> {
  const kind = resumeKind(file.name, file.type);
  if (!kind) throw new Error("Upload a PDF, a Word file (.docx) or a text file.");
  if (file.bytes.byteLength > MAX_RESUME_BYTES) throw new Error("That file is over 4 MB. Try a smaller PDF, or paste the text instead.");
  const text = tidyResumeText(await rawText(kind, file.bytes));
  if (!text) throw new Error("No text was found in that file. If it's a scanned PDF, paste the text instead.");
  return text;
}
