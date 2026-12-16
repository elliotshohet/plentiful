"use client";
import { useEffect, useSyncExternalStore } from "react";
import { api } from "./api-client";
import { mockSessionKey, type MockAccount } from "./contracts";
type State = {
  account: MockAccount | null;
  ready: boolean;
  error: string;
  updatedAt: string;
};
const initial: State = {
  account: null,
  ready: false,
  error: "",
  updatedAt: "",
};
let state = initial,
  generation = 0,
  controller: AbortController | undefined,
  inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}
function invalidate() {
  generation++;
  controller?.abort();
  inflight = null;
}
function refresh() {
  if (inflight) return inflight;
  const version = generation;
  controller = new AbortController();
  inflight = (async () => {
    try {
      const id = localStorage.getItem(mockSessionKey);
      if (!id) {
        emit({ ...initial, ready: true });
        return;
      }
      const account = await api<MockAccount>(
        "/api/accounts/" + encodeURIComponent(id),
        { signal: controller!.signal },
      );
      if (generation === version && localStorage.getItem(mockSessionKey) === id)
        emit({
          account,
          ready: true,
          error: "",
          updatedAt: new Date().toISOString(),
        });
    } catch (e) {
      if (generation === version)
        emit({ ...state, ready: true, error: (e as Error).message });
    } finally {
      if (generation === version) inflight = null;
    }
  })();
  return inflight;
}
export function markAccountStale(message: string) {
  emit({ ...state, error: message });
}
export function invalidateAccount() {
  invalidate();
}
export function useAccount() {
  const snapshot = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => initial,
  );
  useEffect(() => {
    void refresh();
    const onFocus = () => {
      if (!document.hidden) void refresh();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === mockSessionKey) {
        invalidate();
        emit({ ...initial, ready: false });
        void refresh();
      }
    };
    const timer = setInterval(onFocus, 30000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  function changeAccount(account: MockAccount | null) {
    invalidate();
    try {
      if (account) localStorage.setItem(mockSessionKey, account.id);
      else localStorage.removeItem(mockSessionKey);
      emit({
        account,
        ready: true,
        error: "",
        updatedAt: new Date().toISOString(),
      });
    } catch {
      emit({
        ...state,
        error: "Browser storage is unavailable. Enable storage and retry.",
      });
    }
  }
  return { ...snapshot, refresh, changeAccount };
}
