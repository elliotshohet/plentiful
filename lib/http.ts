import { randomUUID } from "node:crypto";
import { requestContext, log } from "./observability";
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AppError(400, "INVALID_REQUEST", "Send a JSON object.");
  return value as Record<string, unknown>;
}
export function text(value: unknown, label: string, max = 100): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new AppError(400, "INVALID_REQUEST", label + " is invalid.");
  return value.trim();
}
export async function readJson(request: Request) {
  const max = 256 * 1024;
  if (Number(request.headers.get("content-length")) > max)
    throw new AppError(413, "BODY_TOO_LARGE", "Request exceeds 256 KB.");
  const reader = request.body?.getReader();
  if (!reader) throw new AppError(400, "INVALID_JSON", "Send valid JSON.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new AppError(413, "BODY_TOO_LARGE", "Request exceeds 256 KB.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    try {
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new AppError(400, "INVALID_JSON", "Send valid JSON.");
    }
  } finally {
    reader.releaseLock();
  }
}
export async function body(request: Request) {
  return object(await readJson(request));
}
export async function respond(action: () => Promise<unknown>) {
  const requestId = randomUUID(),
    started = Date.now();
  return requestContext.run({ requestId }, async () => {
    let status = 200,
      data: unknown;
    try {
      data = await action();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (e instanceof AppError) {
        status = e.status;
        data = { error: e.message, code: e.code };
      } else if (code === "23505") {
        status = 409;
        data = { error: "That value is already in use.", code: "CONFLICT" };
      } else {
        status = 503;
        data = {
          error: "The service is temporarily unavailable. Please retry.",
          code: "UNAVAILABLE",
        };
        log("request_failed", {
          error: e instanceof Error ? e.message : "Unknown error",
        });
      }
    }
    log("request_complete", { status, durationMs: Date.now() - started });
    return Response.json(data, {
      status,
      headers: { "X-Request-ID": requestId, "Cache-Control": "no-store" },
    });
  });
}
