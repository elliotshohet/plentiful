import { AsyncLocalStorage } from "node:async_hooks";
export const requestContext = new AsyncLocalStorage<{ requestId: string }>();
export function log(event: string, fields: Record<string, unknown> = {}) {
  if (process.env.LOG_LEVEL === "silent") return;
  console.info(
    JSON.stringify({
      event,
      requestId: requestContext.getStore()?.requestId,
      ...fields,
    }),
  );
}
