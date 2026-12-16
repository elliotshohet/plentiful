import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("wordmark", className)}>
      <img
        className="wordmark-light"
        src="/plentiful-logo.png"
        width="1714"
        height="458"
        alt="Plentiful Technologies"
      />
    </span>
  );
}
