"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api-client";
import { mockSessionKey, type MockAccount } from "./contracts";
export function useAccount() {
  const [account, setAccount] = useState<MockAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const id = localStorage.getItem(mockSessionKey);
      if (!id) {
        setAccount(null);
        setError("");
        return;
      }
      const next = await api<MockAccount>(
        "/api/accounts/" + encodeURIComponent(id),
      );
      if (localStorage.getItem(mockSessionKey) === id) setAccount(next);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 10000);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  function changeAccount(next: MockAccount | null) {
    if (next) localStorage.setItem(mockSessionKey, next.id);
    else localStorage.removeItem(mockSessionKey);
    setAccount(next);
    setError("");
  }
  return { account, ready, error, refresh, changeAccount };
}
