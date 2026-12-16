import type { ComponentProps } from "react";

export function Table(props: ComponentProps<"table">) {
  return (
    <div className="table-wrap" data-slot="table-container">
      <table data-slot="table" {...props} />
    </div>
  );
}
