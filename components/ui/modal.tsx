"use client";
import { useRef } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { Button } from "./button";

let lastLauncher: HTMLElement | null = null;
export function Modal({
  title,
  description,
  onClose,
  children,
  busy = false,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
  busy?: boolean;
}) {
  const launcher = useRef(
    typeof document !== "undefined"
      ? (document.activeElement as HTMLElement)
      : null,
  );
  if (
    launcher.current &&
    launcher.current !== document.body &&
    !launcher.current.closest('[role="dialog"]')
  )
    lastLauncher = launcher.current;
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        <Dialog.Content
          className="market-modal dialog-content fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            requestAnimationFrame(() => {
              // A checkout can hand off directly to a receipt dialog. Let the
              // new focus scope own focus, and resolve launchers after unmount.
              if (document.querySelector('[role="dialog"]')) return;
              const usable = (element: HTMLElement | null) =>
                element?.isConnected &&
                element !== document.body &&
                !element.closest('[role="dialog"], [inert]') &&
                element.getClientRects().length > 0 &&
                !element.matches(":disabled");
              const target = usable(launcher.current)
                ? launcher.current
                : usable(lastLauncher)
                  ? lastLauncher
                  : document.getElementById("main-content");
              target?.focus();
            });
          }}
          onEscapeKeyDown={(e) => {
            if (busy) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="text-2xl font-semibold">
              {title}
            </Dialog.Title>
            <Button aria-label="Close dialog" disabled={busy} onClick={onClose}>
              <X size={20} />
            </Button>
          </div>
          <Dialog.Description className="mb-5 mt-2 text-sm text-muted">
            {description}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
