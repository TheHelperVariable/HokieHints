const API_BASE = (typeof chrome !== "undefined" && chrome.runtime?.id)
  ? "http://localhost:8000"
  : (import.meta.env.VITE_API_BASE || "http://localhost:8000");

export const isExtension = () =>
  typeof chrome !== "undefined" && !!chrome.runtime?.id;

export class CooldownError extends Error {
  constructor(tier, availableAt) {
    super("cooldown");
    this.name = "CooldownError";
    this.tier = tier;
    this.availableAt = new Date(availableAt); // parsed Date object
  }

  /** Returns "X min Y sec" until availableAt */
  timeRemaining() {
    const diffMs = this.availableAt - Date.now();
    if (diffMs <= 0) return "now";
    const totalSecs = Math.ceil(diffMs / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
    if (mins > 0) return `${mins} min`;
    return `${secs}s`;
  }

  /** Formatted local time string */
  availableAtLocal() {
    return this.availableAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
}

export async function requestHint({ studentId, assignmentId, code, hypothesis }) {
  const res = await fetch(`${API_BASE}/api/hint`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      student_id: studentId,
      assignment_id: assignmentId,
      code,
      hypothesis,
    }),
  });
  if (!res.ok) {
    const err = await res.json();
    // Structured cooldown response from the backend
    if (res.status === 429 && err.detail?.type === "cooldown") {
      throw new CooldownError(err.detail.tier, err.detail.available_at);
    }
    throw new Error(err.detail || "Failed to get hint");
  }
  return res.json();
}


export async function getSession(studentId, assignmentId) {
  const res = await fetch(
    `${API_BASE}/api/session/${studentId}/${assignmentId}`
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to load session");
  return res.json();
}

export async function getAssignments() {
  const res = await fetch(`${API_BASE}/api/assignments`);
  if (!res.ok) throw new Error("Failed to load assignments");
  return res.json();
}

export async function getAnalytics(assignmentId) {
  const res = await fetch(`${API_BASE}/api/analytics/${assignmentId}`);
  if (!res.ok) throw new Error("Failed to load analytics");
  return res.json();
}

export async function scanPage({ pageText, studentId }) {
  const res = await fetch(`${API_BASE}/api/page-scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page_text: pageText, student_id: studentId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to scan page");
  }
  return res.json();
}
