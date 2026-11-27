/**
 * Absolute URL for API calls. In the browser dev server, defaults to http://localhost:3000
 * so requests hit Express directly (avoids flaky proxy / HTML fallback issues).
 * Set VITE_API_URL in .env when the API is on another host (e.g. production).
 * In Vitest mode is "test" — keep relative /api paths so fetch mocks match.
 */
export function apiUrl(path) {
  const p = path.startsWith("/") ? path : `/${path}`;
  const envBase = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
  if (envBase) return `${envBase}${p}`;
  if (import.meta.env.DEV && import.meta.env.MODE !== "test") {
    return `http://localhost:3000${p}`;
  }
  return p;
}

/**
 * Base URL for Socket.IO — must match the Express server that runs socket.io.
 * In dev, default io() connects to the Vite app (5173) while API/notifications use :3000,
 * so notification:new never reaches the client. Use this for io(socketIoOrigin(), …).
 */
export function socketIoOrigin() {
  if (import.meta.env.MODE === "test") return null;
  const envBase = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
  if (envBase) return envBase;
  if (import.meta.env.DEV) return "http://localhost:3000";
  return null;
}

/** Read body as JSON if possible; otherwise return { errorText } for friendly errors. */
export async function readJsonResponse(res) {
  const text = await res.text();
  if (!text) {
    return { ok: res.ok, data: null };
  }
  try {
    return { ok: res.ok, data: JSON.parse(text) };
  } catch {
    // Non-JSON body (HTML error page, proxy page) is always a failed read for API callers.
    return {
      ok: false,
      data: null,
      errorText: text.slice(0, 200),
      isHtml: text.trimStart().startsWith("<"),
    };
  }
}
