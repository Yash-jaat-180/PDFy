export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

export type JobStatus = {
  state: "waiting" | "active" | "completed" | "failed" | "delayed" | "prioritized" | "waiting-children" | "not_found" | "unknown";
  store?: string;
  pages?: number;
  error?: string;
};

export type Answer = { answer: string; pages?: number[] };

/** Upload a PDF to the Node server. XHR (not fetch) so we get upload progress. */
export function uploadPdf(file: File, onProgress: (pct: number) => void): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);

    xhr.open("POST", `${API_URL}/uploadfile`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { id?: string; message?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body.id) resolve({ id: body.id });
      else reject(new Error(body.message || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Cannot reach the PDFy server. Is it running on " + API_URL + "?"));
    xhr.send(form);
  });
}

export async function getStatus(id: string): Promise<JobStatus> {
  const res = await fetch(`${API_URL}/status/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (res.status === 404) return { state: "not_found" };
  if (!res.ok) throw new Error(`Status check failed (${res.status})`);
  return res.json();
}

export async function askQuestion(question: string, store: string, signal?: AbortSignal): Promise<Answer> {
  const res = await fetch(`${API_URL}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, store }),
    signal,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

/** Fire-and-forget: wakes the AI service, which sleeps when idle on free hosting. */
export function wakeAiService() {
  fetch(`${API_URL}/health/ai`, { cache: "no-store" }).catch(() => {});
}
