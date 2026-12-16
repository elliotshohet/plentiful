"use client";
import { useEffect, useState } from "react";
export function useQueryState(
  key: string,
  fallback: string,
  allowed?: readonly string[],
) {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    function sync() {
      const saved = new URLSearchParams(location.search).get(key);
      setValue(
        saved && (!allowed || allowed.includes(saved)) ? saved : fallback,
      );
    }
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [key, fallback, allowed?.join(",")]);
  function update(next: string) {
    const url = new URL(location.href);
    if (key === "section") {
      for (const filter of [
        "q",
        "status",
        "from",
        "to",
        "merchant",
        "customer",
      ])
        url.searchParams.delete(filter);
    }
    if (next === fallback || !next) url.searchParams.delete(key);
    else url.searchParams.set(key, next);
    window.history.pushState({}, "", url);
    setValue(next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  return [value, update] as const;
}
