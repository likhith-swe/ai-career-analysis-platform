export function errorResponse(error: unknown, fallback = "The request could not be completed.") {
  const message = error instanceof Error ? error.message : fallback;
  const status = /required|must|invalid|unsupported|Use a|Only a few|too long|credentials|exists|sign in/i.test(message) ? 400 : 500;
  return Response.json({ error: message || fallback }, { status });
}

export function cleanText(value: FormDataEntryValue | null, max = 120_000) {
  return typeof value === "string" ? value.replace(/\u0000/g, "").trim().slice(0, max) : "";
}
