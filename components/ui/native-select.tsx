import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function NativeSelect({
  className,
  ...props
}: ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn("min-h-11 max-w-full cursor-pointer rounded-lg", className)}
      {...props}
    />
  );
}
