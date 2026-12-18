export function escapeHtml(text: string): string {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeHexColor(
  color: string | undefined,
  fallback = "#38BDF8"
): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

export function safeCoord(val: number, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

export function sanitizeTextInput(val: string, maxLen = 500): string {
  return String(val ?? "")
    .replace(/<\s*script\b[^>]*>.*?<\s*\/\s*script\s*>/gi, "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, "")
    .slice(0, maxLen);
}
