export const LOCATIONS = [
  { slug: "chicago", name: "Chicago Plant", code: "CHICAGO" },
  { slug: "pwsaz", name: "PWSAZ", code: "PWSAZ" },
  { slug: "esls", name: "ESLS", code: "ESLS" },
  { slug: "esmi", name: "ESMI", code: "ESMI" },
  { slug: "eshd", name: "ESHD", code: "ESHD" },
  { slug: "uc1", name: "UC1", code: "UC1" },
  { slug: "uc2", name: "UC2", code: "UC2" },
  { slug: "rd", name: "R&D", code: "R&D" },
] as const;

export type LocationSlug = (typeof LOCATIONS)[number]["slug"];
export type LocationCode = (typeof LOCATIONS)[number]["code"];

export function normalizeLocation(value?: string | null): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "chicago" || normalized === "chicago plant") return "Chicago Plant";
  if (["pwsil", "chicago", "chicago plant"].includes(normalized)) return normalized === "pwsil" ? "PWSIL" : "Chicago Plant";
  if (normalized === "pwsaz") return "PWSAZ";
  if (normalized === "esls") return "ESLS";
  if (normalized === "esmi") return "ESMI";
  if (normalized === "eshd") return "ESHD";
  if (normalized === "uc1") return "UC1";
  if (normalized === "uc2") return "UC2";
  if (normalized === "r&d" || normalized === "r d" || normalized === "rnd") return "R&D";
  return value.trim();
}

export function locationToSlug(location?: string | null): LocationSlug | undefined {
  const normalized = normalizeLocation(location)?.toLowerCase();
  if (!normalized) return undefined;
  if (normalized.includes("chicago") || normalized === "pwsil") return "chicago";
  const exact = LOCATIONS.find((item) => item.code.toLowerCase() === normalized);
  return exact?.slug;
}

export function slugToLocation(slug: string): (typeof LOCATIONS)[number] | undefined {
  return LOCATIONS.find((item) => item.slug === slug.toLowerCase());
}
