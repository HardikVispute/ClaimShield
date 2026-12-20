/**
 * Shared backend API base URL helper.
 * - Uses NEXT_PUBLIC_API_URL when explicitly configured (e.g., separate backend host).
 * - Uses http://127.0.0.1:8000 during local `next dev` on port 3000.
 * - Uses same-origin "" in production / Vercel multi-service mode (/api/* rewrites).
 */
export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "");
  if (configured) {
    return configured;
  }
  if (
    typeof window !== "undefined" &&
    process.env.NODE_ENV !== "production" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1") &&
    window.location.port === "3000"
  ) {
    return "http://127.0.0.1:8000";
  }
  return "";
}

export const API_BASE = getApiBase();
