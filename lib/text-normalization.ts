const SPACE_VARIANTS = /[\u00A0\u202F\u2007]/g;
const APOSTROPHE_VARIANTS = /[’‘`´]/g;
const QUOTE_VARIANTS = /[“”„‟«»]/g;
const DASH_VARIANTS = /[‐‑‒–—−]/g;
const BOUNDARY_PUNCTUATION =
  /^[\s"'`“”„‟‘’«»()[\]{}.,;:!?…-]+|[\s"'`“”„‟‘’«»()[\]{}.,;:!?…-]+$/g;

function normalizeTypography(value: string) {
  return value
    .replace(SPACE_VARIANTS, " ")
    .replace(APOSTROPHE_VARIANTS, "'")
    .replace(QUOTE_VARIANTS, '"')
    .replace(DASH_VARIANTS, "-");
}

export function normalizeTextForComparison(value: string) {
  return normalizeTypography(value).trim().replace(/\s+/g, " ");
}

export function normalizeComparisonKey(
  value: string,
  options: {
    stripBoundaryPunctuation?: boolean;
  } = {},
) {
  const normalized = normalizeTextForComparison(value);
  const withoutBoundaryPunctuation = options.stripBoundaryPunctuation
    ? normalized.replace(BOUNDARY_PUNCTUATION, "")
    : normalized;

  return withoutBoundaryPunctuation.toLocaleLowerCase("fr");
}

export function areTextsEquivalentForComparison(left: string, right: string) {
  return (
    normalizeComparisonKey(left, { stripBoundaryPunctuation: true }) ===
    normalizeComparisonKey(right, { stripBoundaryPunctuation: true })
  );
}

export function hasMeaningfulComparisonText(value: string) {
  return normalizeComparisonKey(value, { stripBoundaryPunctuation: true }).length > 0;
}
