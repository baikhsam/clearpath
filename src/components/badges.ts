/** Badge colors as utilities, so they win over the shadcn variant's background. */
export const BADGE = {
  turn: "border-transparent bg-[var(--turn-bg)] text-[var(--turn-ink)]",
  must: "border-transparent bg-[var(--delete-bg)] text-[var(--delete-ink)] font-semibold",
  fixed: "border-transparent bg-[var(--insert-bg)] text-[var(--insert-line)] font-semibold",
  neutral: "border-border bg-card text-muted-foreground",
};
