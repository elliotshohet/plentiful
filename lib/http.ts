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
export async function body(request: Request) {
  try {
    return object(await request.json());
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(400, "INVALID_JSON", "Send valid JSON.");
  }
}
export async function respond(action: () => Promise<unknown>) {
  try {
    return Response.json(await action());
  } catch (e) {
    if (e instanceof AppError)
      return Response.json(
        { error: e.message, code: e.code },
        { status: e.status },
      );
    const code = (e as { code?: string })?.code;
    if (code === "23505")
      return Response.json(
        { error: "That value is already in use.", code: "CONFLICT" },
        { status: 409 },
      );
    console.error("Request failed", e);
    return Response.json(
      {
        error:
          "The database is unavailable or the operation failed. Please retry.",
        code: "UNAVAILABLE",
      },
      { status: 503 },
    );
  }
}
