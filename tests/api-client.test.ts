import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../lib/api-client";
test("uncertain payment recovery retains its reference across session expiry and malformed success", () => {
  for (const [status, code] of [
    [401, "SIGN_IN_REQUIRED"],
    [200, "PROTOCOL"],
    [503, "UNAVAILABLE"],
    [0, "TRANSPORT"],
  ] as const)
    assert.equal(new ApiError(status, code, "retry").definitive, false);
  assert.equal(new ApiError(402, "DECLINED", "declined").definitive, true);
});
