export const resources = [
  "flights",
  "accommodations",
  "insurance",
  "cards",
  "order",
  "ideas",
  "categories",
  "items",
] as const;
export type Resource = (typeof resources)[number];
export function resourcePath(kind: Resource, trip: string) {
  switch (kind) {
    case "categories":
    case "items":
      return "/api/checklist-master";
    case "cards":
    case "order":
      return "/api/cards";
    case "ideas":
      return "/api/trip-ideas";
    default:
      return "/api/trips/" + trip + "/" + kind;
  }
}
export type Row = Record<string, unknown>;
export function resourceRows(kind: Resource, data: unknown): Row[] {
  const root = data as Record<string, Row[]> | undefined;
  if (kind === "flights") return root?.segments || [];
  if (kind === "categories" || kind === "items") return root?.[kind] || [];
  return Array.isArray(data) ? data : [];
}
export function resourceVersion(kind: Resource, data: unknown, id: string) {
  if (kind === "insurance") {
    const insurance = (
      data as { insurance?: { policies: Row[]; declined_user_ids: string[] } }
    )?.insurance;
    return JSON.stringify([
      insurance?.declined_user_ids?.includes(id) ?? false,
      (insurance?.policies || [])
        .filter((p) => p.user_id === id)
        .map((p) => [
          p.id,
          p.insured_name,
          p.provider_name,
          p.policy_number,
          p.document_id,
        ]),
    ]);
  }
  const rows = resourceRows(kind, data);
  if (kind === "order") return JSON.stringify(rows.map((r) => r.id));
  const row = rows.find((r) => r.id === id);
  if (!row) return null;
  if (kind === "cards")
    return JSON.stringify([row.nickname, row.last_four, row.brand]);
  if (kind === "categories") return JSON.stringify([row.name, row.icon_key]);
  if (kind === "items") return JSON.stringify([row.title, row.category_id]);
  return String(row.updated_at || row.created_at || "");
}
