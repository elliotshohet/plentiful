import type { ComponentProps, ElementType } from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  as: Component = "div",
  ...props
}: ComponentProps<"div"> & { as?: ElementType }) {
  return (
    <Component
      data-slot="card"
      className={cn("min-w-0 rounded-xl", className)}
      {...props}
    />
  );
}
