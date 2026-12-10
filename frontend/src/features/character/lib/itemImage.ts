import itemImageMap from "@/../const/itemImageMap.json";

export function getItemImagePath(code: number | null | undefined): string | null {
  if (!code) return null;
  return (itemImageMap as Record<string, string>)[String(code)] ?? null;
}
