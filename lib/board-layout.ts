export type BoardLayout = "list" | "pipeline" | "people";

/** The list is the default: anything saved it doesn't know (missing, old, corrupt) opens it. */
export function parseBoardLayout(saved: unknown): BoardLayout {
  return saved === "pipeline" || saved === "people" ? saved : "list";
}
