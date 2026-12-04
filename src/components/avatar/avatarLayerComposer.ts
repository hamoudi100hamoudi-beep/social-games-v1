export interface LayeredAvatarColors {
  background: string;
  skin: string;
  shirt: string;
}

export interface LayeredAvatarIndices {
  bgIdx: number;
  skinIdx: number;
  shirtIdx: number;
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
  hair: {
    id: string;
    color: string;
    fill: string;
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
export const DEFAULT_HAIR_COLOR = '#4A2D1C';

export const STATIC_FALLBACK_AVATAR_SRC = '/assets/avatars/avatar-01.webp';

export const DEFAULT_LAYERED_AVATAR_ID = 'avatar-01-layered';
export const DEFAULT_LAYERED_INDICES: LayeredAvatarIndices = {
  bgIdx: 0,
  skinIdx: 0,
  shirtIdx: 0,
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

export const FIRST_VISIT_DEFAULT_AVATAR = 'a1:08-00-01';

export const LAYERED_AVATAR_PRESETS: Record<string, LayeredAvatarColors> = {
  experimentalDefault: {
    background: BG_PALETTE[0],
    skin: SKIN_PALETTE[0],
    shirt: SHIRT_PALETTE[0],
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
    hair: {
      id: DEFAULT_HAIR_ID,
      color: DEFAULT_HAIR_COLOR,
      fill: '/assets/avatars/avatar-01-layers/avatar-hair-01-fill.webp',
      lines: '/assets/avatars/avatar-01-layers/avatar-hair-01-lines.webp',
    },
  },
};

const COMPACT_AVATAR_ID_REGEX = /^a1:(\d{2})-(\d{2})-(\d{2})$/;

// Bounded LRU cache size for composed Blob URLs to prevent unbounded memory growth
const MAX_COMPOSED_CACHE_SIZE = 36;

// Shared image promise cache (each layer URL is decoded once across the app)
const layerImagePromiseCache = new Map<string, Promise<HTMLImageElement>>();

// Shared LRU cache for composed PNG Blob URLs (keyed by hair+avatar+color combination)
const composedAvatarCache = new Map<string, ComposedAvatarResult>();

// Deduplicate concurrent composition requests for the same key
const inFlightCompositionCache = new Map<string, Promise<ComposedAvatarResult>>();

// Single reusable pair of 512x647 HTML canvases + serialized execution queue
let sharedMainCanvas: HTMLCanvasElement | null = null;
let sharedScratchCanvas: HTMLCanvasElement | null = null;
let composeMutex: Promise<void> = Promise.resolve();

function padTwoDigits(index: number): string {
  return index.toString().padStart(2, '0');
}

export function serializeLayeredAvatarId(indices: LayeredAvatarIndices): string {
  const safeBg =
    indices.bgIdx >= 0 && indices.bgIdx < BG_PALETTE.length ? indices.bgIdx : 0;
  const safeSkin =
    indices.skinIdx >= 0 && indices.skinIdx < SKIN_PALETTE.length ? indices.skinIdx : 0;
  const safeShirt =
    indices.shirtIdx >= 0 && indices.shirtIdx < SHIRT_PALETTE.length ? indices.shirtIdx : 0;

  return `a1:${padTwoDigits(safeBg)}-${padTwoDigits(safeSkin)}-${padTwoDigits(safeShirt)}`;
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

  return { bgIdx, skinIdx, shirtIdx };
}

export function resolveLayeredAvatarColors(
  indices: LayeredAvatarIndices
): LayeredAvatarColors {
  return {
    background: BG_PALETTE[indices.bgIdx] ?? BG_PALETTE[0],
    skin: SKIN_PALETTE[indices.skinIdx] ?? SKIN_PALETTE[0],
    shirt: SHIRT_PALETTE[indices.shirtIdx] ?? SHIRT_PALETTE[0],
  };
}

export function isLayeredAvatarId(avatar?: string): boolean {
  return parseLayeredAvatarId(avatar) !== null;
}

function buildCompositionCacheKey(
  indices: LayeredAvatarIndices,
  hairId: string,
  hairColor: string
): string {
  return `${hairId}:${hairColor}|${serializeLayeredAvatarId(indices)}`;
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
    if (
      oldestValue &&
      !oldestValue.isFallback &&
      oldestValue.src.startsWith('blob:') &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      try {
        URL.revokeObjectURL(oldestValue.src);
      } catch {
        // Ignore revoke errors
      }
    }
  }
}

export function getCachedLayeredAvatar(avatar?: string): ComposedAvatarResult | null {
  const parsed = parseLayeredAvatarId(avatar);
  if (!parsed) {
    return null;
  }
  const definition = LAYERED_AVATARS[DEFAULT_LAYERED_AVATAR_ID];
  const cacheKey = buildCompositionCacheKey(
    parsed,
    definition.hair.id,
    definition.hair.color
  );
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

function runSerializedComposition(
  task: () => Promise<ComposedAvatarResult>
): Promise<ComposedAvatarResult> {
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
 * Loads and composes the 6-layer avatar (4 base + 2 hair) onto a 512x647 transparent
 * canvas for a validated avatar ID or palette indices, returning a cached PNG Blob URL.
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
  const cacheKey = buildCompositionCacheKey(
    parsed,
    definition.hair.id,
    definition.hair.color
  );
  const colors = resolveLayeredAvatarColors(parsed);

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
          loadLayerImage(definition.hair.fill),
          loadLayerImage(definition.hair.lines),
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
        drawTintedLayer(
          scratchCtx,
          hairFillImg,
          LAYERED_AVATAR_HAIR_OFFSET_X,
          LAYERED_AVATAR_HAIR_OFFSET_Y,
          LAYERED_AVATAR_HAIR_WIDTH,
          LAYERED_AVATAR_HAIR_HEIGHT,
          definition.hair.color
        );
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 6. Hair ink lines (491x647 at X=10, Y=0, unmodified)
        mainCtx.drawImage(
          hairLinesImg,
          LAYERED_AVATAR_HAIR_OFFSET_X,
          LAYERED_AVATAR_HAIR_OFFSET_Y,
          LAYERED_AVATAR_HAIR_WIDTH,
          LAYERED_AVATAR_HAIR_HEIGHT
        );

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
