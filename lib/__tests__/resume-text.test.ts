import { describe, expect, it } from "vitest";
import { Document, Packer, Paragraph } from "docx";
import { MAX_RESUME_BYTES, MAX_RESUME_CHARS, extractResumeText, resumeKind, tidyResumeText } from "@/lib/resume-text";

/** A one-page PDF whose only content is `line`, with a correct cross-reference table. */
function tinyPdf(line: string): Uint8Array {
  const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((obj, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}

async function tinyDocx(lines: string[]): Promise<Uint8Array> {
  const doc = new Document({ sections: [{ children: lines.map((l) => new Paragraph(l)) }] });
  return new Uint8Array(await Packer.toBuffer(doc));
}

describe("resumeKind", () => {
  it("knows PDFs, Word files and text files by name or type", () => {
    expect(resumeKind("cv.PDF", "")).toBe("pdf");
    expect(resumeKind("cv", "application/pdf")).toBe("pdf");
    expect(resumeKind("cv.docx", "")).toBe("docx");
    expect(resumeKind("cv", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe("docx");
    expect(resumeKind("cv.md", "")).toBe("text");
    expect(resumeKind("cv", "text/plain")).toBe("text");
  });

  it("refuses other files, including old .doc files", () => {
    expect(resumeKind("cv.doc", "application/msword")).toBeNull();
    expect(resumeKind("photo.png", "image/png")).toBeNull();
  });
});

describe("tidyResumeText", () => {
  it("collapses spaces and blank runs but keeps line breaks", () => {
    expect(tidyResumeText("  Ada   Lovelace \r\n\r\n\r\n\tDirector  ")).toBe("Ada Lovelace\n\nDirector");
  });

  it("cuts very long text", () => {
    expect(tidyResumeText("x".repeat(MAX_RESUME_CHARS + 10))).toHaveLength(MAX_RESUME_CHARS);
  });
});

describe("extractResumeText", () => {
  // O — One per kind
  it("reads a PDF", async () => {
    const text = await extractResumeText({ name: "cv.pdf", type: "application/pdf", bytes: tinyPdf("Ada Lovelace Design Director") });
    expect(text).toContain("Ada Lovelace Design Director");
  });

  it("reads a Word file", async () => {
    const bytes = await tinyDocx(["Ada Lovelace", "Design Director"]);
    expect(await extractResumeText({ name: "cv.docx", type: "", bytes })).toBe("Ada Lovelace\n\nDesign Director");
  });

  it("reads a text file", async () => {
    const bytes = new TextEncoder().encode("Ada Lovelace\nDesign Director");
    expect(await extractResumeText({ name: "cv.txt", type: "text/plain", bytes })).toBe("Ada Lovelace\nDesign Director");
  });

  // E — Exceptions
  it("refuses an unsupported file", async () => {
    await expect(extractResumeText({ name: "cv.doc", type: "", bytes: new Uint8Array(1) })).rejects.toThrow(/PDF, a Word file/);
  });

  it("refuses a file over the size limit", async () => {
    await expect(extractResumeText({ name: "cv.txt", type: "", bytes: new Uint8Array(MAX_RESUME_BYTES + 1) })).rejects.toThrow(/over 4 MB/);
  });

  it("explains a file that won't open", async () => {
    await expect(extractResumeText({ name: "cv.pdf", type: "", bytes: new TextEncoder().encode("not a pdf") })).rejects.toThrow(/couldn't be opened/);
  });

  it("explains a file with no text", async () => {
    await expect(extractResumeText({ name: "cv.txt", type: "", bytes: new TextEncoder().encode("   \n  ") })).rejects.toThrow(/No text was found/);
  });
});
