/**
 * Triggers a genuine binary file download (official PDF or vaulted medical document)
 * using fetch + Blob URL so authentication headers are preserved cleanly.
 */
export async function downloadAuthenticatedFile(
  url: string,
  fallbackFilename: string,
  token?: string | null
): Promise<void> {
  const headers: Record<string, string> = {};
  if (token) {
    headers["X-Session-Token"] = token;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    let detail = "Could not download this file right now.";
    try {
      const errJson = await res.json();
      if (errJson?.detail) detail = String(errJson.detail);
    } catch {
      // ignore non-json error
    }
    throw new Error(detail);
  }

  let filename = fallbackFilename;
  const cd = res.headers.get("Content-Disposition") || "";
  const match = cd.match(/filename="?([^"]+)"?/i);
  if (match?.[1]) {
    filename = match[1];
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
