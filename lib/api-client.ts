export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public requestId?: string,
  ) {
    super(message);
  }
  get definitive() {
    return (
      this.status >= 400 &&
      this.status < 500 &&
      this.status !== 401 &&
      this.code !== "PROTOCOL"
    );
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (
    typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("scenario") === "offline"
  )
    throw new ApiError(
      0,
      "TRANSPORT",
      "Demo offline scenario. Open Demo tools to return to the connected preview.",
    );
  const timeout = AbortSignal.timeout(12000);
  let response: Response;
  try {
    response = await fetch(path, {
      cache: "no-store",
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new ApiError(
      0,
      "TRANSPORT",
      "Connection interrupted or timed out. A submitted payment may have completed; recover its receipt before starting again.",
    );
  }
  const requestId = response.headers.get("X-Request-ID") ?? undefined;
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "PROTOCOL",
      "The server returned an unreadable response. Recover the original payment before trying a new one.",
      requestId,
    );
  }
  if (!response.ok)
    throw new ApiError(
      response.status,
      data.code ?? "ERROR",
      data.error ?? "Request failed.",
      requestId,
    );
  if (!data || typeof data !== "object")
    throw new ApiError(
      response.status,
      "PROTOCOL",
      "The server returned an incomplete response.",
      requestId,
    );
  return data as T;
}
