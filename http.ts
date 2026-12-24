import type { ExtensionToolContext } from "@earendil-works/pi-coding-agent";

const MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 2000;

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function retryDelay(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
    }
    const date = Date.parse(header);
    if (!Number.isNaN(date)) {
      return Math.min(Math.max(date - Date.now(), 0), MAX_RETRY_DELAY_MS);
    }
  }
  return Math.min(300 * 3 ** (attempt - 1), MAX_RETRY_DELAY_MS);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function apiError(data: any, status: number) {
  const { message, type, code, param } = data?.error ?? {};
  const text = typeof message === "string" ? message : "";
  if (!text) {
    return new Error(`DeepSeek request failed (HTTP ${status})`);
  }
  const tags: string[] = [];
  for (const value of [code, type, param]) {
    if (typeof value === "string" && value && !text.includes(value) && !tags.includes(value)) {
      tags.push(value);
    }
  }
  return new Error(
    `DeepSeek request failed (HTTP ${status}): ${text}${tags.length > 0 ? ` (${tags.join(", ")})` : ""}`,
  );
}

export async function callDeepSeek(
  ctx: ExtensionToolContext,
  path: "search" | "fetch",
  body: unknown,
  signal?: AbortSignal,
) {
  const apiKey = await ctx.modelRegistry.getApiKeyForProvider("deepseek");
  if (!apiKey) {
    throw new Error("No DeepSeek API key. Run '/login deepseek' to authenticate.");
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let response: Response;
    try {
      response = await fetch(`https://api.deepseek.com/v1/tools/${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not reach DeepSeek: ${reason}`);
    }

    const raw = await response.text();
    if (isRetryableStatus(response.status) && attempt < MAX_ATTEMPTS) {
      await sleep(retryDelay(response, attempt), signal);
      continue;
    }

    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      // A proxy may return HTML.
      const hint = raw.replace(/\s+/g, " ").trim().slice(0, 200);
      throw new Error(`DeepSeek returned a non-JSON response (HTTP ${response.status})${hint ? `: ${hint}` : ""}`);
    }

    if (!response.ok) {
      throw apiError(data, response.status);
    }
    return data;
  }

  throw new Error(`DeepSeek request failed after ${MAX_ATTEMPTS} attempts`);
}
