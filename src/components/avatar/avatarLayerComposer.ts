import {
  DEFAULT_HAIR_CODE,
  DEFAULT_HAIR_COLOR_INDEX,
  HAIR_PALETTE,
  HairCatalogItem,
  getHairByCode,
  isValidHairColorIndex,
  resolveHairColor,
} from './hairCatalog';

export interface LayeredAvatarColors {
  background: string;
  skin: string;
  shirt: string;
  hair: string;
}

export interface LayeredAvatarIndices {
  bgIdx: number;
  skinIdx: number;
  shirtIdx: number;
  hairCode: string;
  hairColorIdx: number;
}

export interface LayeredAvatarDefinition {
  id: string;
  compactPrefix: string;
  layers: {
    background: string;
    skin: string;
    shirt: string;
    lines: string;
  };
}

export interface ComposedAvatarResult {
  src: string;
  isFallback: boolean;
}

export const LAYERED_AVATAR_CANVAS_WIDTH = 512;
export const LAYERED_AVATAR_CANVAS_HEIGHT = 647;

export const LAYERED_AVATAR_BASE_WIDTH = 491;
export const LAYERED_AVATAR_BASE_HEIGHT = 512;
export const LAYERED_AVATAR_BASE_OFFSET_X = 10;
export const LAYERED_AVATAR_BASE_OFFSET_Y = 135;

export const LAYERED_AVATAR_HAIR_WIDTH = 491;
export const LAYERED_AVATAR_HAIR_HEIGHT = 647;
export const LAYERED_AVATAR_HAIR_OFFSET_X = 10;
export const LAYERED_AVATAR_HAIR_OFFSET_Y = 0;

export const DEFAULT_HAIR_ID = 'hair-01';
export const DEFAULT_HAIR_COLOR = HAIR_PALETTE[DEFAULT_HAIR_COLOR_INDEX];

export const STATIC_FALLBACK_AVATAR_SRC = '/assets/avatars/avatar-01.webp';

export const DEFAULT_LAYERED_AVATAR_ID = 'avatar-01-layered';
export const DEFAULT_LAYERED_INDICES: LayeredAvatarIndices = {
  bgIdx: 0,
  skinIdx: 0,
  shirtIdx: 0,
  hairCode: DEFAULT_HAIR_CODE,
  hairColorIdx: DEFAULT_HAIR_COLOR_INDEX,
};

/**
 * Curated, centralized color palettes (index 0 matches initial experimental colors).
 * Only colors from these palettes can be selected or rendered.
 */
export const BG_PALETTE = [
  '#3B9FCB', // 00 - Default sky ocean
  '#38BDF8', // 01 - Bright cyan
  '#60A5FA', // 02 - Cornflower blue
  '#6366F1', // 03 - Indigo
  '#8B5CF6', // 04 - Violet
  '#A855F7', // 05 - Purple
  '#EC4899', // 06 - Pink
  '#F43F5E', // 07 - Coral rose
  '#FFA94D', // 08 - Warm orange (first-visit default)
  '#FACC15', // 09 - Sunny yellow
  '#4ADE80', // 10 - Mint green
  '#10B981', // 11 - Emerald
  '#14B8A6', // 12 - Teal
  '#64748B', // 13 - Slate
  '#334155', // 14 - Deep slate
] as const;

export const SKIN_PALETTE = [
  '#EFC29F', // 00 - Default warm peach
  '#FDE2D0', // 01 - Porcelain
  '#F8D5C2', // 02 - Fair warm
  '#F5C6A5', // 03 - Light beige
  '#ECC09B', // 04 - Light golden
  '#E5B28A', // 05 - Medium peach
  '#DDA375', // 06 - Warm tan
  '#CE9367', // 07 - Caramel
  '#B97C52', // 08 - Bronze
  '#9F643E', // 09 - Chestnut
  '#865031', // 10 - Espresso
  '#6E3E26', // 11 - Cocoa
  '#C9E4CA', // 12 - Playful mint
  '#BAE6FD', // 13 - Playful ice
  '#DDD6FE', // 14 - Playful lavender
] as const;

export const SHIRT_PALETTE = [
  '#FFC801', // 00 - Default golden yellow
  '#F97316', // 01 - Vibrant orange (first-visit default)
  '#F59E0B', // 02 - Amber
  '#EF4444', // 03 - Crimson red
  '#EC4899', // 04 - Magenta pink
  '#A855F7', // 05 - Vivid purple
  '#6366F1', // 06 - Indigo
  '#3B82F6', // 07 - Royal blue
  '#0EA5E9', // 08 - Sky blue
  '#14B8A6', // 09 - Teal
  '#22C55E', // 10 - Emerald green
  '#84CC16', // 11 - Lime green
  '#F8FAFC', // 12 - Crisp white
  '#94A3B8', // 13 - Cool gray
  '#334155', // 14 - Charcoal slate
] as const;

export const FIRST_VISIT_DEFAULT_AVATAR = 'a1:08-00-01-01-00';

export const LAYERED_AVATAR_PRESETS: Record<string, LayeredAvatarColors> = {
  experimentalDefault: {
    background: BG_PALETTE[0],
    skin: SKIN_PALETTE[0],
    shirt: SHIRT_PALETTE[0],
    hair: DEFAULT_HAIR_COLOR,
  },
};

export const LAYERED_AVATARS: Record<string, LayeredAvatarDefinition> = {
  [DEFAULT_LAYERED_AVATAR_ID]: {
    id: DEFAULT_LAYERED_AVATAR_ID,
    compactPrefix: 'a1',
    layers: {
      background: '/assets/avatars/avatar-01-layers/avatar-background.webp',
      skin: '/assets/avatars/avatar-01-layers/avatar-skin.webp',
      shirt: '/assets/avatars/avatar-01-layers/avatar-shirt.webp',
      lines: '/assets/avatars/avatar-01-layers/avatar-lines.webp',
    },
  },
};

// Supports both legacy 3-part ("a1:BG-SK-SH") and 5-part ("a1:BG-SK-SH-HR-HC") IDs.
const COMPACT_AVATAR_ID_REGEX = /^a1:(\d{2})-(\d{2})-(\d{2})(?:-(\d{2})-(\d{2}))?$/;

// Bounded LRU cache size for composed Blob URLs
const MAX_COMPOSED_CACHE_SIZE = 36;

// Bounded fallback thumbnail cache (used only if CSS mask-image is unsupported)
const MAX_FALLBACK_HAIR_THUMB_CACHE_SIZE = 24;
const HAIR_FALLBACK_THUMB_WIDTH = 192;
const HAIR_FALLBACK_THUMB_HEIGHT = 243;

// Shared image promise cache (each layer URL is loaded & decoded once across the app)
const layerImagePromiseCache = new Map<string, Promise<HTMLImageElement>>();

// Shared LRU cache for composed PNG Blob URLs
const composedAvatarCache = new Map<string, ComposedAvatarResult>();

// Deduplicate concurrent composition requests for the same key
const inFlightCompositionCache = new Map<string, Promise<ComposedAvatarResult>>();

// Active ref-counting + deferred revocation so live <img> URLs are never revoked early
const activeBlobRefCounts = new Map<string, number>();
const pendingRevokeBlobUrls = new Set<string>();

// Fallback thumbnail cache & dedupe map (only populated when CSS mask is unsupported)
const hairThumbFallbackCache = new Map<string, string>();
const hairThumbFallbackInFlight = new Map<string, Promise<string | null>>();

// Single reusable pair of 512x647 HTML canvases + serialized execution queue
let sharedMainCanvas: HTMLCanvasElement | null = null;
let sharedScratchCanvas: HTMLCanvasElement | null = null;
let sharedThumbCanvas: HTMLCanvasElement | null = null;
let composeMutex: Promise<void> = Promise.resolve();

function padTwoDigits(index: number): string {
  return index.toString().padStart(2, '0');
}

function revokeBlobUrlSafely(src: string): void {
  if (
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function' &&
    src.startsWith('blob:')
  ) {
    try {
      URL.revokeObjectURL(src);
    } catch {
      // Ignore revoke errors
    }
  }
}

export function retainComposedAvatarUrl(src?: string | null): void {
  if (!src || !src.startsWith('blob:')) {
    return;
  }
  pendingRevokeBlobUrls.delete(src);
  activeBlobRefCounts.set(src, (activeBlobRefCounts.get(src) ?? 0) + 1);
}

export function releaseComposedAvatarUrl(src?: string | null): void {
  if (!src || !src.startsWith('blob:')) {
    return;
  }
  const current = activeBlobRefCounts.get(src) ?? 0;
  if (current <= 1) {
    activeBlobRefCounts.delete(src);
    if (pendingRevokeBlobUrls.has(src)) {
      pendingRevokeBlobUrls.delete(src);
      revokeBlobUrlSafely(src);
    }
  } else {
    activeBlobRefCounts.set(src, current - 1);
  }
}

export function serializeLayeredAvatarId(indices: LayeredAvatarIndices): string {
  const safeBg =
    indices.bgIdx >= 0 && indices.bgIdx < BG_PALETTE.length ? indices.bgIdx : 0;
  const safeSkin =
    indices.skinIdx >= 0 && indices.skinIdx < SKIN_PALETTE.length ? indices.skinIdx : 0;
  const safeShirt =
    indices.shirtIdx >= 0 && indices.shirtIdx < SHIRT_PALETTE.length ? indices.shirtIdx : 0;
  const validHair = getHairByCode(indices.hairCode);
  const safeHairCode = validHair ? validHair.code : DEFAULT_HAIR_CODE;
  const safeHairColor = isValidHairColorIndex(indices.hairColorIdx)
    ? indices.hairColorIdx
    : DEFAULT_HAIR_COLOR_INDEX;

  return `a1:${padTwoDigits(safeBg)}-${padTwoDigits(safeSkin)}-${padTwoDigits(safeShirt)}-${safeHairCode}-${padTwoDigits(safeHairColor)}`;
}

export function parseLayeredAvatarId(avatar?: string): LayeredAvatarIndices | null {
  if (!avatar || typeof avatar !== 'string') {
    return null;
  }

  if (avatar === DEFAULT_LAYERED_AVATAR_ID) {
    return { ...DEFAULT_LAYERED_INDICES };
  }

  const match = COMPACT_AVATAR_ID_REGEX.exec(avatar);
  if (!match) {
    return null;
  }

  const bgIdx = Number.parseInt(match[1], 10);
  const skinIdx = Number.parseInt(match[2], 10);
  const shirtIdx = Number.parseInt(match[3], 10);

  if (
    bgIdx < 0 ||
    bgIdx >= BG_PALETTE.length ||
    skinIdx < 0 ||
    skinIdx >= SKIN_PALETTE.length ||
    shirtIdx < 0 ||
    shirtIdx >= SHIRT_PALETTE.length
  ) {
    return null;
  }

  // Legacy 3-part format defaults to hair-01 and default dark brown color
  if (match[4] === undefined || match[5] === undefined) {
    return {
      bgIdx,
      skinIdx,
      shirtIdx,
      hairCode: DEFAULT_HAIR_CODE,
      hairColorIdx: DEFAULT_HAIR_COLOR_INDEX,
    };
  }

  const hairItem = getHairByCode(match[4]);
  const hairColorIdx = Number.parseInt(match[5], 10);
  if (!hairItem || !isValidHairColorIndex(hairColorIdx)) {
    return null;
  }

  return {
    bgIdx,
    skinIdx,
    shirtIdx,
    hairCode: hairItem.code,
    hairColorIdx,
  };
}

export function resolveLayeredAvatarColors(
  indices: LayeredAvatarIndices
): LayeredAvatarColors {
  return {
    background: BG_PALETTE[indices.bgIdx] ?? BG_PALETTE[0],
    skin: SKIN_PALETTE[indices.skinIdx] ?? SKIN_PALETTE[0],
    shirt: SHIRT_PALETTE[indices.shirtIdx] ?? SHIRT_PALETTE[0],
    hair: resolveHairColor(indices.hairColorIdx),
  };
}

export function isLayeredAvatarId(avatar?: string): boolean {
  return parseLayeredAvatarId(avatar) !== null;
}

function resolveHairForIndices(indices: LayeredAvatarIndices): HairCatalogItem {
  return (
    getHairByCode(indices.hairCode) ??
    getHairByCode(DEFAULT_HAIR_CODE) ?? {
      id: DEFAULT_HAIR_ID,
      code: DEFAULT_HAIR_CODE,
      labelKey: 'customizer.hairs.hair01',
      fillSrc: '/assets/avatars/avatar-01-layers/avatar-hair-01-fill.webp',
      linesSrc: '/assets/avatars/avatar-01-layers/avatar-hair-01-lines.webp',
      order: 1,
      defaultColorIdx: DEFAULT_HAIR_COLOR_INDEX,
    }
  );
}

function buildCompositionCacheKey(
  indices: LayeredAvatarIndices,
  hair: HairCatalogItem,
  hairColor: string
): string {
  const safeBg = padTwoDigits(
    indices.bgIdx >= 0 && indices.bgIdx < BG_PALETTE.length ? indices.bgIdx : 0
  );
  const safeSkin = padTwoDigits(
    indices.skinIdx >= 0 && indices.skinIdx < SKIN_PALETTE.length ? indices.skinIdx : 0
  );
  const safeShirt = padTwoDigits(
    indices.shirtIdx >= 0 && indices.shirtIdx < SHIRT_PALETTE.length ? indices.shirtIdx : 0
  );
  const hasHairVisual = Boolean(hair.fillSrc || hair.linesSrc);
  const hairPart = hasHairVisual ? `${hair.id}:${hairColor}` : hair.id;
  return `${hairPart}|${safeBg}-${safeSkin}-${safeShirt}`;
}

function touchCacheEntry(
  key: string,
  value: ComposedAvatarResult
): ComposedAvatarResult {
  composedAvatarCache.delete(key);
  composedAvatarCache.set(key, value);
  return value;
}

function setCacheEntry(key: string, value: ComposedAvatarResult): void {
  if (composedAvatarCache.has(key)) {
    composedAvatarCache.delete(key);
  }
  composedAvatarCache.set(key, value);

  while (composedAvatarCache.size > MAX_COMPOSED_CACHE_SIZE) {
    const oldestKey = composedAvatarCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestValue = composedAvatarCache.get(oldestKey);
    composedAvatarCache.delete(oldestKey);
    if (oldestValue && !oldestValue.isFallback && oldestValue.src.startsWith('blob:')) {
      if ((activeBlobRefCounts.get(oldestValue.src) ?? 0) > 0) {
        pendingRevokeBlobUrls.add(oldestValue.src);
      } else {
        revokeBlobUrlSafely(oldestValue.src);
      }
    }
  }
}

export function getCachedLayeredAvatar(avatar?: string): ComposedAvatarResult | null {
  const parsed = parseLayeredAvatarId(avatar);
  if (!parsed) {
    return null;
  }
  const hair = resolveHairForIndices(parsed);
  const hairColor = resolveHairColor(parsed.hairColorIdx);
  const cacheKey = buildCompositionCacheKey(parsed, hair, hairColor);
  const existing = composedAvatarCache.get(cacheKey);
  if (!existing) {
    return null;
  }
  return touchCacheEntry(cacheKey, existing);
}

function loadLayerImage(src: string): Promise<HTMLImageElement> {
  const existing = layerImagePromiseCache.get(src);
  if (existing) {
    return existing;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image API unavailable'));
      return;
    }

    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(
          () => resolve(img),
          () => resolve(img)
        );
      } else {
        resolve(img);
      }
    };

    img.onerror = () => {
      layerImagePromiseCache.delete(src);
      reject(new Error(`Failed to load avatar layer: ${src}`));
    };

    img.src = src;
  });

  layerImagePromiseCache.set(src, promise);
  return promise;
}

function getSharedCanvases(): {
  mainCanvas: HTMLCanvasElement;
  mainCtx: CanvasRenderingContext2D;
  scratchCanvas: HTMLCanvasElement;
  scratchCtx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') {
    return null;
  }

  if (!sharedMainCanvas) {
    sharedMainCanvas = document.createElement('canvas');
    sharedMainCanvas.width = LAYERED_AVATAR_CANVAS_WIDTH;
    sharedMainCanvas.height = LAYERED_AVATAR_CANVAS_HEIGHT;
  }

  if (!sharedScratchCanvas) {
    sharedScratchCanvas = document.createElement('canvas');
    sharedScratchCanvas.width = LAYERED_AVATAR_CANVAS_WIDTH;
    sharedScratchCanvas.height = LAYERED_AVATAR_CANVAS_HEIGHT;
  }

  const mainCtx = sharedMainCanvas.getContext('2d');
  const scratchCtx = sharedScratchCanvas.getContext('2d');
  if (!mainCtx || !scratchCtx) {
    return null;
  }

  return {
    mainCanvas: sharedMainCanvas,
    mainCtx,
    scratchCanvas: sharedScratchCanvas,
    scratchCtx,
  };
}

function drawTintedLayer(
  scratchCtx: CanvasRenderingContext2D,
  layerImg: HTMLImageElement,
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
  color: string,
  clipMaskImg?: HTMLImageElement,
  clipOffsetX = offsetX,
  clipOffsetY = offsetY,
  clipWidth = width,
  clipHeight = height
): void {
  scratchCtx.globalCompositeOperation = 'source-over';
  scratchCtx.clearRect(
    0,
    0,
    LAYERED_AVATAR_CANVAS_WIDTH,
    LAYERED_AVATAR_CANVAS_HEIGHT
  );

  // Place source layer at its exact coordinates without stretching or cropping
  scratchCtx.drawImage(layerImg, offsetX, offsetY, width, height);

  // Replace RGB color while preserving the layer's exact alpha channel & anti-aliased edges
  scratchCtx.globalCompositeOperation = 'source-in';
  scratchCtx.fillStyle = color;
  scratchCtx.fillRect(
    0,
    0,
    LAYERED_AVATAR_CANVAS_WIDTH,
    LAYERED_AVATAR_CANVAS_HEIGHT
  );

  // Optionally constrain layer (e.g., shirt) strictly inside the background circle alpha
  if (clipMaskImg) {
    scratchCtx.globalCompositeOperation = 'destination-in';
    scratchCtx.drawImage(
      clipMaskImg,
      clipOffsetX,
      clipOffsetY,
      clipWidth,
      clipHeight
    );
  }

  scratchCtx.globalCompositeOperation = 'source-over';
}

function runSerializedComposition<T>(task: () => Promise<T>): Promise<T> {
  const next = composeMutex.then(task, task);
  composeMutex = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

async function preDecodeBlobUrl(blobUrl: string): Promise<void> {
  if (typeof Image === 'undefined') {
    return;
  }

  const img = new Image();
  img.decoding = 'sync';
  img.src = blobUrl;

  try {
    if (typeof img.decode === 'function') {
      await img.decode();
    } else {
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });
    }
  } catch {
    // Ignore decode rejection; browser falls back to normal image load
  }
}

/**
 * Fallback helper ONLY for browsers that lack CSS mask-image / -webkit-mask-image support.
 * Renders compact tinted hair fill + ink lines into a bounded data-URL cache without
 * touching `composedAvatarCache`.
 */
export function getOrComposeHairThumbnailFallback(
  hair: HairCatalogItem,
  hairColor: string
): Promise<string | null> {
  if (!hair.fillSrc && !hair.linesSrc) {
    return Promise.resolve(null);
  }

  const cacheKey = `${hair.id}:${hairColor}`;
  const cached = hairThumbFallbackCache.get(cacheKey);
  if (cached) {
    hairThumbFallbackCache.delete(cacheKey);
    hairThumbFallbackCache.set(cacheKey, cached);
    return Promise.resolve(cached);
  }

  const inFlight = hairThumbFallbackInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const work = (async (): Promise<string | null> => {
    try {
      const [fillImg, linesImg] = await Promise.all([
        hair.fillSrc ? loadLayerImage(hair.fillSrc) : Promise.resolve(null),
        hair.linesSrc ? loadLayerImage(hair.linesSrc) : Promise.resolve(null),
      ]);

      return await runSerializedComposition(async () => {
        const alreadyCached = hairThumbFallbackCache.get(cacheKey);
        if (alreadyCached) {
          return alreadyCached;
        }
        if (typeof document === 'undefined') {
          return null;
        }
        if (!sharedThumbCanvas) {
          sharedThumbCanvas = document.createElement('canvas');
          sharedThumbCanvas.width = HAIR_FALLBACK_THUMB_WIDTH;
          sharedThumbCanvas.height = HAIR_FALLBACK_THUMB_HEIGHT;
        }
        const ctx = sharedThumbCanvas.getContext('2d');
        if (!ctx) {
          return null;
        }

        const scaleX = HAIR_FALLBACK_THUMB_WIDTH / LAYERED_AVATAR_CANVAS_WIDTH;
        const scaleY = HAIR_FALLBACK_THUMB_HEIGHT / LAYERED_AVATAR_CANVAS_HEIGHT;
        const dx = LAYERED_AVATAR_HAIR_OFFSET_X * scaleX;
        const dy = LAYERED_AVATAR_HAIR_OFFSET_Y * scaleY;
        const dw = LAYERED_AVATAR_HAIR_WIDTH * scaleX;
        const dh = LAYERED_AVATAR_HAIR_HEIGHT * scaleY;

        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, HAIR_FALLBACK_THUMB_WIDTH, HAIR_FALLBACK_THUMB_HEIGHT);

        if (fillImg) {
          ctx.drawImage(fillImg, dx, dy, dw, dh);
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = hairColor;
          ctx.fillRect(0, 0, HAIR_FALLBACK_THUMB_WIDTH, HAIR_FALLBACK_THUMB_HEIGHT);
          ctx.globalCompositeOperation = 'source-over';
        }

        if (linesImg) {
          ctx.drawImage(linesImg, dx, dy, dw, dh);
        }

        const dataUrl = sharedThumbCanvas.toDataURL('image/png');
        hairThumbFallbackCache.set(cacheKey, dataUrl);
        while (hairThumbFallbackCache.size > MAX_FALLBACK_HAIR_THUMB_CACHE_SIZE) {
          const oldest = hairThumbFallbackCache.keys().next().value;
          if (oldest === undefined) break;
          hairThumbFallbackCache.delete(oldest);
        }
        return dataUrl;
      });
    } catch {
      return null;
    } finally {
      hairThumbFallbackInFlight.delete(cacheKey);
    }
  })();

  hairThumbFallbackInFlight.set(cacheKey, work);
  return work;
}

/**
 * Loads and composes the layered avatar onto a 512x647 transparent canvas
 * (1. Background, 2. Skin, 3. Shirt, 4. Avatar Ink, 5. Hair Fill, 6. Hair Ink),
 * returning a cached PNG Blob URL.
 */
export function getOrComposeLayeredAvatar(
  avatarOrIndices: string | LayeredAvatarIndices
): Promise<ComposedAvatarResult> {
  const parsed =
    typeof avatarOrIndices === 'string'
      ? parseLayeredAvatarId(avatarOrIndices)
      : avatarOrIndices;

  if (!parsed) {
    return Promise.resolve({
      src: STATIC_FALLBACK_AVATAR_SRC,
      isFallback: true,
    });
  }

  const definition = LAYERED_AVATARS[DEFAULT_LAYERED_AVATAR_ID];
  const hair = resolveHairForIndices(parsed);
  const colors = resolveLayeredAvatarColors(parsed);
  const cacheKey = buildCompositionCacheKey(parsed, hair, colors.hair);

  const cached = composedAvatarCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(touchCacheEntry(cacheKey, cached));
  }

  const inFlight = inFlightCompositionCache.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const workPromise = (async (): Promise<ComposedAvatarResult> => {
    try {
      const [bgImg, skinImg, shirtImg, linesImg, hairFillImg, hairLinesImg] =
        await Promise.all([
          loadLayerImage(definition.layers.background),
          loadLayerImage(definition.layers.skin),
          loadLayerImage(definition.layers.shirt),
          loadLayerImage(definition.layers.lines),
          hair.fillSrc ? loadLayerImage(hair.fillSrc) : Promise.resolve(null),
          hair.linesSrc ? loadLayerImage(hair.linesSrc) : Promise.resolve(null),
        ]);

      return await runSerializedComposition(async () => {
        const alreadyComposed = composedAvatarCache.get(cacheKey);
        if (alreadyComposed) {
          return touchCacheEntry(cacheKey, alreadyComposed);
        }

        const canvases = getSharedCanvases();
        if (!canvases) {
          return { src: STATIC_FALLBACK_AVATAR_SRC, isFallback: true };
        }

        const { mainCanvas, mainCtx, scratchCanvas, scratchCtx } = canvases;

        mainCtx.globalCompositeOperation = 'source-over';
        mainCtx.clearRect(
          0,
          0,
          LAYERED_AVATAR_CANVAS_WIDTH,
          LAYERED_AVATAR_CANVAS_HEIGHT
        );

        // 1. Background circle (491x512 at X=10, Y=135)
        drawTintedLayer(
          scratchCtx,
          bgImg,
          LAYERED_AVATAR_BASE_OFFSET_X,
          LAYERED_AVATAR_BASE_OFFSET_Y,
          LAYERED_AVATAR_BASE_WIDTH,
          LAYERED_AVATAR_BASE_HEIGHT,
          colors.background
        );
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 2. Skin (head remains unclipped above the circular frame)
        drawTintedLayer(
          scratchCtx,
          skinImg,
          LAYERED_AVATAR_BASE_OFFSET_X,
          LAYERED_AVATAR_BASE_OFFSET_Y,
          LAYERED_AVATAR_BASE_WIDTH,
          LAYERED_AVATAR_BASE_HEIGHT,
          colors.skin
        );
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 3. Shirt (clipped to background circle alpha so no stray shirt pixels leak outside)
        drawTintedLayer(
          scratchCtx,
          shirtImg,
          LAYERED_AVATAR_BASE_OFFSET_X,
          LAYERED_AVATAR_BASE_OFFSET_Y,
          LAYERED_AVATAR_BASE_WIDTH,
          LAYERED_AVATAR_BASE_HEIGHT,
          colors.shirt,
          bgImg
        );
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 4. Avatar ink lines (unmodified)
        mainCtx.drawImage(
          linesImg,
          LAYERED_AVATAR_BASE_OFFSET_X,
          LAYERED_AVATAR_BASE_OFFSET_Y,
          LAYERED_AVATAR_BASE_WIDTH,
          LAYERED_AVATAR_BASE_HEIGHT
        );

        // 5. Hair fill (491x647 at X=10, Y=0, tinted via alpha mask, unclipped)
        if (hairFillImg) {
          drawTintedLayer(
            scratchCtx,
            hairFillImg,
            LAYERED_AVATAR_HAIR_OFFSET_X,
            LAYERED_AVATAR_HAIR_OFFSET_Y,
            LAYERED_AVATAR_HAIR_WIDTH,
            LAYERED_AVATAR_HAIR_HEIGHT,
            colors.hair
          );
          mainCtx.drawImage(scratchCanvas, 0, 0);
        }

        // 6. Hair ink lines (491x647 at X=10, Y=0, unmodified)
        if (hairLinesImg) {
          mainCtx.drawImage(
            hairLinesImg,
            LAYERED_AVATAR_HAIR_OFFSET_X,
            LAYERED_AVATAR_HAIR_OFFSET_Y,
            LAYERED_AVATAR_HAIR_WIDTH,
            LAYERED_AVATAR_HAIR_HEIGHT
          );
        }

        const pngBlob = await canvasToPngBlob(mainCanvas);
        if (
          !pngBlob ||
          typeof URL === 'undefined' ||
          typeof URL.createObjectURL !== 'function'
        ) {
          return { src: STATIC_FALLBACK_AVATAR_SRC, isFallback: true };
        }

        const blobUrl = URL.createObjectURL(pngBlob);
        await preDecodeBlobUrl(blobUrl);
        const result: ComposedAvatarResult = { src: blobUrl, isFallback: false };
        setCacheEntry(cacheKey, result);
        return result;
      });
    } catch {
      // Fall back to static avatar-01 if any layer fails to load (do not poison cache)
      return {
        src: STATIC_FALLBACK_AVATAR_SRC,
        isFallback: true,
      };
    } finally {
      inFlightCompositionCache.delete(cacheKey);
    }
  })();

  inFlightCompositionCache.set(cacheKey, workPromise);
  return workPromise;
}
