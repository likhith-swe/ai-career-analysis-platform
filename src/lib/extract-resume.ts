import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export async function extractResumeFile(file: File) {
  if (file.size > 8 * 1024 * 1024) throw new Error("Resume files must be 8 MB or smaller.");
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  if (extension === "pdf" || file.type === "application/pdf") {
    const document = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(document, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
  } else if (extension === "docx" || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value;
  } else if (["txt", "md", "text"].includes(extension) || file.type.startsWith("text/")) {
    text = buffer.toString("utf8");
  } else {
    throw new Error("Use a text-based PDF, DOCX, TXT or MD file. Legacy DOC and scanned images are not supported.");
  }
  const cleaned = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").trim();
  if (cleaned.length < 80) {
    throw new Error("Only a few characters could be extracted. If this is a scanned PDF, export a text-based PDF or paste the resume text instead.");
  }
  if (cleaned.length > 120_000) throw new Error("The extracted resume is too long. Keep it under 120,000 characters.");
  return cleaned;
}
