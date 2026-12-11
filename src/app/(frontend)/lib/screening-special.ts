import type {
  IScreeningDistributor,
  IScreeningSpecial,
  SpecialType,
} from "@/interfaces/IScreenings";

// Fallback wording when a special screening has a type but no label of its
// own. Most marked screenings carry a specialLabel (e.g. "Repremiera RESET").
const SPECIAL_TYPE_LABELS: Record<SpecialType, string> = {
  cycle: "Cykl",
  anniversary: "Rocznica",
  rerelease: "Repremiera",
  festival: "Festiwal",
  meeting: "Spotkanie",
  live_music: "Muzyka na żywo",
  club: "Klub filmowy",
  marathon: "Maraton",
};

/**
 * Visible label of a special screening: its own label (or the type's
 * fallback) and the edition note, e.g. "Repremiera RESET · 4K".
 * null for a regular screening.
 */
export const screeningSpecialLabel = (
  screening: IScreeningSpecial
): string | null => {
  const base =
    screening.specialLabel?.trim() ||
    (screening.specialType
      ? (SPECIAL_TYPE_LABELS[screening.specialType] ?? null)
      : null);
  const note = screening.editionNote?.trim() || null;
  if (base && note) return `${base} · ${note}`;
  return base ?? note;
};

/**
 * The distributor shared by the screenings that have one, or null when
 * none has one or they name different distributors.
 */
export const sharedScreeningDistributor = (
  screenings: IScreeningSpecial[]
): IScreeningDistributor | null => {
  const bySlug = new Map<string, IScreeningDistributor>();
  for (const { distributor } of screenings) {
    if (distributor) bySlug.set(distributor.slug, distributor);
  }
  return bySlug.size === 1 ? [...bySlug.values()][0] : null;
};

/**
 * Keeps only the special fields that are set. Listings serialize thousands
 * of screenings into the RSC payload, so regular ones must not grow by null
 * keys.
 */
export const pickScreeningSpecial = (
  screening: IScreeningSpecial
): IScreeningSpecial => ({
  ...(screening.specialType ? { specialType: screening.specialType } : {}),
  ...(screening.specialLabel ? { specialLabel: screening.specialLabel } : {}),
  ...(screening.editionNote ? { editionNote: screening.editionNote } : {}),
  ...(screening.seriesSlug ? { seriesSlug: screening.seriesSlug } : {}),
  ...(screening.distributor ? { distributor: screening.distributor } : {}),
});
