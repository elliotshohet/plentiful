"use client";
import { useEffect, useRef, useState } from "react";
import { Search, RefreshCw } from "lucide-react";
import { api } from "@/lib/api-client";
import type { ReportKind, ReportPage } from "@/lib/reporting";
import { useQueryState } from "@/lib/use-query-state";
import { Button } from "./button";
import { Input } from "./input";
import { NativeSelect } from "./native-select";
import { field, money } from "@/lib/format";
export function RecordBrowser<T>({
  kind,
  customer,
  merchant,
  render,
  title,
  showScopes = true,
}: {
  kind: ReportKind;
  customer?: string;
  merchant?: string;
  render: (row: T) => React.ReactNode;
  title: string;
  showScopes?: boolean;
}) {
  const fixedCustomer = customer !== undefined,
    fixedMerchant = merchant !== undefined;
  const [scopedMerchant, setScopedMerchant] = useQueryState("merchant", "");
  const [scopedCustomer, setScopedCustomer] = useQueryState("customer", "");
  customer = customer ?? scopedCustomer;
  merchant = merchant ?? scopedMerchant;
  const [q, setQ] = useQueryState("q", "");
  const [status, setStatus] = useQueryState("status", "", [
    "",
    "paid",
    "pending",
    "draft",
    "cancelled",
    "declined",
  ]);
  const [from, setFrom] = useQueryState("from", ""),
    [to, setTo] = useQueryState("to", "");
  const [pages, setPages] = useState<ReportPage<T>[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const searchKey = JSON.stringify({
    kind,
    customer,
    merchant,
    q,
    status,
    from,
    to,
    revision,
  });
  useEffect(() => {
    const version = ++generation.current;
    const controller = new AbortController();
    setPages([]);
    setBusy(true);
    setError("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        kind,
        q,
        status,
        from,
        to,
        ...(customer ? { customer } : {}),
        ...(merchant ? { merchant } : {}),
      });
      api<ReportPage<T>>("/api/reports?" + params, {
        signal: controller.signal,
      })
        .then((page) => {
          if (version === generation.current) setPages([page]);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        })
        .finally(() => {
          if (version === generation.current) setBusy(false);
        });
    }, 200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [searchKey]);
  async function more() {
    const cursor = pages.at(-1)?.nextCursor;
    if (!cursor) return;
    const version = generation.current;
    setBusy(true);
    try {
      const params = new URLSearchParams({
        kind,
        q,
        status,
        from,
        to,
        cursor,
        ...(customer ? { customer } : {}),
        ...(merchant ? { merchant } : {}),
      });
      const next = await api<ReportPage<T>>("/api/reports?" + params);
      if (version === generation.current) setPages((p) => [...p, next]);
    } catch (e) {
      if (version === generation.current) setError((e as Error).message);
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  const rows = pages.flatMap((p) => p.rows),
    total = pages[0]?.total;
  return (
    <section aria-label={title} className="grid min-w-0 gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span className="flex items-center gap-2">
            <Search size={16} aria-hidden="true" />
            Search {title.toLowerCase()}
          </span>
          <Input
            className={field}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name or reference"
          />
        </label>
        {["bills", "attempts"].includes(kind) && (
          <label className="grid gap-1 text-sm">
            Status
            <NativeSelect
              aria-label="Status"
              className={field}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {(kind === "bills"
                ? ["paid", "pending", "draft", "cancelled"]
                : ["paid", "declined"]
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </NativeSelect>
          </label>
        )}
        {kind === "payments" && showScopes && (
          <>
            {!fixedMerchant && (
              <label className="grid gap-1 text-sm">
                Merchant ID
                <Input
                  className={field}
                  value={scopedMerchant}
                  onChange={(e) => setScopedMerchant(e.target.value)}
                />
              </label>
            )}
            {!fixedCustomer && (
              <label className="grid gap-1 text-sm">
                Customer ID
                <Input
                  className={field}
                  value={scopedCustomer}
                  onChange={(e) => setScopedCustomer(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {!["customers", "merchants"].includes(kind) && (
          <>
            <label className="grid gap-1 text-sm">
              From date
              <Input
                className={field}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Through date
              <Input
                className={field}
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted">
          {busy && !pages.length
            ? "Loading records…"
            : total === undefined
              ? ""
              : rows.length + " of " + total + " matching records"}
          {pages[0] && ["payments", "bills"].includes(kind)
            ? " · Filtered total " + money(pages[0].filteredTotal)
            : ""}
        </p>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              if (!fixedMerchant) setScopedMerchant("");
              if (!fixedCustomer) setScopedCustomer("");
              setQ("");
              setStatus("");
              setFrom("");
              setTo("");
            }}
          >
            Reset filters
          </Button>
          <Button
            aria-label={"Refresh " + title.toLowerCase()}
            disabled={busy}
            onClick={() => setRevision((r) => r + 1)}
          >
            <RefreshCw size={16} />
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
          <Button onClick={() => setRevision((r) => r + 1)}>Retry</Button>
        </p>
      )}
      {pages.length > 0 && !rows.length && (
        <p className="rounded-lg border border-edge bg-surface p-5">
          No records match these filters.
        </p>
      )}
      <div className="grid min-w-0 gap-3">{rows.map(render)}</div>
      {pages.at(-1)?.nextCursor && (
        <Button
          className="border border-edge"
          disabled={busy}
          onClick={() => void more()}
        >
          {busy ? "Loading…" : "Load more"}
        </Button>
      )}
      {pages[0] && (
        <p className="text-xs text-muted">
          Snapshot {new Date(pages.at(-1)!.asOf).toLocaleString()} · Refresh to
          include newer activity.
        </p>
      )}
    </section>
  );
}
