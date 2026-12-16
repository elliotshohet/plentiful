"use client";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { Button } from "./button";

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
