export interface HairCatalogItem {
  id: string;
  code: string;
  labelKey: string;
  fillSrc: string | null;
  linesSrc: string | null;
  /** Reserved for future separate back-layer hair assets (not rendered in current front-only phase). */
  backFillSrc?: string | null;
  /** Reserved for future separate back-layer hair ink assets (not rendered in current front-only phase). */
  backLinesSrc?: string | null;
  order: number;
  defaultColorIdx?: number;
}

export const HAIR_NEUTRAL_HEAD_SRC =
  '/assets/avatars/avatar-01-layers/avatar-head-neutral.webp';

export const NONE_HAIR_CODE = '00';
export const DEFAULT_HAIR_CODE = '01';
export const DEFAULT_HAIR_COLOR_INDEX = 0;

/**
 * Centralized 15-color hair palette (index 00 matches default '#4A2D1C').
 * Only colors from this allowlist can be selected or rendered.
 */
export const HAIR_PALETTE = [
  '#4A2D1C', // 00 - Dark brown (default)
  '#242424', // 01 - Black
  '#6B3E26', // 02 - Chocolate
  '#8B5A3C', // 03 - Brown
  '#A65E32', // 04 - Chestnut
  '#C56A3D', // 05 - Reddish brown
  '#D97732', // 06 - Copper
  '#E5B95C', // 07 - Golden blonde
  '#F2D98D', // 08 - Blonde
  '#F3E6BF', // 09 - Light blonde
  '#8F969F', // 10 - Gray
  '#D8DCE2', // 11 - Silver
  '#3B82F6', // 12 - Blue
  '#8B5CF6', // 13 - Violet
  '#D96BAA', // 14 - Pink
] as const;

/**
 * Declarative registry of available hairstyles.
 * Rules:
 * - Never derive a hairstyle ID from its array position; always use fixed 2-digit `code`.
 * - Never change or reuse a published `code`.
 * - Register new hairstyles here with a new unique 2-digit `code` and `order`.
 */
export const HAIR_CATALOG: readonly HairCatalogItem[] = [
  {
    id: 'none',
    code: NONE_HAIR_CODE,
    labelKey: 'customizer.hairs.none',
    fillSrc: null,
    linesSrc: null,
    order: 0,
  },
  {
    id: 'hair-01',
    code: DEFAULT_HAIR_CODE,
    labelKey: 'customizer.hairs.hair01',
    fillSrc: '/assets/avatars/avatar-01-layers/avatar-hair-01-fill.webp',
    linesSrc: '/assets/avatars/avatar-01-layers/avatar-hair-01-lines.webp',
    order: 1,
    defaultColorIdx: DEFAULT_HAIR_COLOR_INDEX,
  },
] as const;

const HAIR_BY_CODE = new Map<string, HairCatalogItem>(
  HAIR_CATALOG.map((item) => [item.code, item])
);

const HAIR_BY_ID = new Map<string, HairCatalogItem>(
  HAIR_CATALOG.map((item) => [item.id, item])
);

const ORDERED_HAIR_CATALOG: readonly HairCatalogItem[] = [...HAIR_CATALOG].sort(
  (a, b) => a.order - b.order
);

export function getHairByCode(code?: string): HairCatalogItem | null {
  if (!code || typeof code !== 'string') {
    return null;
  }
  return HAIR_BY_CODE.get(code) ?? null;
}

export function getHairById(id?: string): HairCatalogItem | null {
  if (!id || typeof id !== 'string') {
    return null;
  }
  return HAIR_BY_ID.get(id) ?? null;
}

export function getOrderedHairCatalog(): readonly HairCatalogItem[] {
  return ORDERED_HAIR_CATALOG;
}

export function isValidHairColorIndex(idx: number): boolean {
  return Number.isInteger(idx) && idx >= 0 && idx < HAIR_PALETTE.length;
}

export function resolveHairColor(hairColorIdx: number): string {
  return HAIR_PALETTE[hairColorIdx] ?? HAIR_PALETTE[DEFAULT_HAIR_COLOR_INDEX];
}
