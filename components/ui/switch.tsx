"use client";

import type { ComponentProps } from "react";
import { Switch as Primitive } from "radix-ui";
import { cn } from "@/lib/utils";

// shadcn/ui Switch with a 44px interaction target.
export function Switch({
  className,
  ...props
}: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      data-slot="switch"
      className={cn(
        "group relative flex h-11 w-12 shrink-0 cursor-pointer items-center rounded-lg disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute inset-x-0 h-7 rounded-full bg-slate-400 group-data-[state=checked]:bg-[#00786d]" />
      <Primitive.Thumb className="relative ml-1 size-5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5" />
    </Primitive.Root>
  );
}
