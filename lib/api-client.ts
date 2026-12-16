export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "NETWORK",
      "The server did not respond. Retry to recover your payment.",
    );
  }
  if (!response.ok)
    throw new ApiError(
      response.status,
      data.code ?? "ERROR",
      data.error ?? "Request failed.",
    );
  return data;
}
