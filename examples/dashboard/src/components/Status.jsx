const DOT = {
  pending: "bg-amber-500",
  paid: "bg-blue-500",
  fulfilled: "bg-emerald-600",
  refunded: "bg-red-500",
  cancelled: "ring-1 ring-soft ring-inset",
};

// Status is never colour alone: a dot plus the word.
export function Status({ value }) {
  return (
    <span class="inline-flex items-center gap-1.5 capitalize">
      <span class={"size-2 rounded-full " + (DOT[value] ?? "bg-soft")} />
      {value}
    </span>
  );
}
