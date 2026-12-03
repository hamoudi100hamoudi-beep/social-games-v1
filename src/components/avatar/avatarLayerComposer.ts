export interface LayeredAvatarColors {
  background: string;
  skin: string;
  shirt: string;
}

export interface LayeredAvatarDefinition {
  id: string;
  layers: {
    background: string;
    skin: string;
    shirt: string;
    lines: string;
  };
  defaultColors: LayeredAvatarColors;
}

export interface ComposedAvatarResult {
  src: string;
  isFallback: boolean;
}

export const LAYERED_AVATAR_CANVAS_SIZE = 512;
export const LAYERED_AVATAR_SOURCE_WIDTH = 491;
export const LAYERED_AVATAR_SOURCE_HEIGHT = 512;
export const LAYERED_AVATAR_OFFSET_X = Math.floor(
  (LAYERED_AVATAR_CANVAS_SIZE - LAYERED_AVATAR_SOURCE_WIDTH) / 2
);
export const LAYERED_AVATAR_OFFSET_Y = 0;

export const STATIC_FALLBACK_AVATAR_SRC = '/assets/avatars/avatar-01.webp';

/**
 * Centralized color presets and layer definitions for customizable avatars.
 * Additional presets or customizable color options can be added here later.
 */
export const LAYERED_AVATAR_PRESETS: Record<string, LayeredAvatarColors> = {
  experimentalDefault: {
    background: '#3B9FCB',
    skin: '#EFC29F',
    shirt: '#FFC801',
  },
};

export const LAYERED_AVATARS: Record<string, LayeredAvatarDefinition> = {
  'avatar-01-layered': {
    id: 'avatar-01-layered',
    layers: {
      background: '/assets/avatars/avatar-01-layers/avatar-background.webp',
      skin: '/assets/avatars/avatar-01-layers/avatar-skin.webp',
      shirt: '/assets/avatars/avatar-01-layers/avatar-shirt.webp',
      lines: '/assets/avatars/avatar-01-layers/avatar-lines.webp',
    },
    defaultColors: LAYERED_AVATAR_PRESETS.experimentalDefault,
  },
};

// Shared image promise cache (each layer URL is decoded once across the app)
const layerImagePromiseCache = new Map<string, Promise<HTMLImageElement>>();

// Shared composed PNG Blob URL cache (keyed by avatar ID + color combination)
const composedAvatarCache = new Map<string, ComposedAvatarResult>();

// Deduplicate concurrent composition requests for the same key
const inFlightCompositionCache = new Map<string, Promise<ComposedAvatarResult>>();

// Single reusable pair of 512x512 HTML canvases + serialized execution queue
let sharedMainCanvas: HTMLCanvasElement | null = null;
let sharedScratchCanvas: HTMLCanvasElement | null = null;
let composeMutex: Promise<void> = Promise.resolve();

export function isLayeredAvatarId(avatar?: string): boolean {
  return Boolean(avatar && Object.prototype.hasOwnProperty.call(LAYERED_AVATARS, avatar));
}

function buildCompositionCacheKey(
  id: string,
  colors: LayeredAvatarColors
): string {
  return `${id}|${colors.background}|${colors.skin}|${colors.shirt}`;
}

export function getCachedLayeredAvatar(avatar?: string): ComposedAvatarResult | null {
  if (!avatar || !isLayeredAvatarId(avatar)) {
    return null;
  }
  const definition = LAYERED_AVATARS[avatar];
  const cacheKey = buildCompositionCacheKey(definition.id, definition.defaultColors);
  return composedAvatarCache.get(cacheKey) ?? null;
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
    sharedMainCanvas.width = LAYERED_AVATAR_CANVAS_SIZE;
    sharedMainCanvas.height = LAYERED_AVATAR_CANVAS_SIZE;
  }

  if (!sharedScratchCanvas) {
    sharedScratchCanvas = document.createElement('canvas');
    sharedScratchCanvas.width = LAYERED_AVATAR_CANVAS_SIZE;
    sharedScratchCanvas.height = LAYERED_AVATAR_CANVAS_SIZE;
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
  color: string,
  clipMaskImg?: HTMLImageElement
): void {
  scratchCtx.globalCompositeOperation = 'source-over';
  scratchCtx.clearRect(0, 0, LAYERED_AVATAR_CANVAS_SIZE, LAYERED_AVATAR_CANVAS_SIZE);

  // Draw the original 491x512 layer centered horizontally inside 512x512 without scaling
  scratchCtx.drawImage(
    layerImg,
    LAYERED_AVATAR_OFFSET_X,
    LAYERED_AVATAR_OFFSET_Y,
    LAYERED_AVATAR_SOURCE_WIDTH,
    LAYERED_AVATAR_SOURCE_HEIGHT
  );

  // Replace RGB color while preserving the layer's exact alpha channel & anti-aliased edges
  scratchCtx.globalCompositeOperation = 'source-in';
  scratchCtx.fillStyle = color;
  scratchCtx.fillRect(0, 0, LAYERED_AVATAR_CANVAS_SIZE, LAYERED_AVATAR_CANVAS_SIZE);

  // Optionally constrain layer (e.g., shirt) strictly inside the background circle alpha
  if (clipMaskImg) {
    scratchCtx.globalCompositeOperation = 'destination-in';
    scratchCtx.drawImage(
      clipMaskImg,
      LAYERED_AVATAR_OFFSET_X,
      LAYERED_AVATAR_OFFSET_Y,
      LAYERED_AVATAR_SOURCE_WIDTH,
      LAYERED_AVATAR_SOURCE_HEIGHT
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

/**
 * Loads and composes the 4-layer avatar once per color combination,
 * returning a cached PNG Blob URL (or static fallback on error).
 */
export function getOrComposeLayeredAvatar(
  avatar: string
): Promise<ComposedAvatarResult> {
  if (!isLayeredAvatarId(avatar)) {
    return Promise.resolve({
      src: STATIC_FALLBACK_AVATAR_SRC,
      isFallback: true,
    });
  }

  const definition = LAYERED_AVATARS[avatar];
  const colors = definition.defaultColors;
  const cacheKey = buildCompositionCacheKey(definition.id, colors);

  const cached = composedAvatarCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  const inFlight = inFlightCompositionCache.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const workPromise = (async (): Promise<ComposedAvatarResult> => {
    try {
      const [bgImg, skinImg, shirtImg, linesImg] = await Promise.all([
        loadLayerImage(definition.layers.background),
        loadLayerImage(definition.layers.skin),
        loadLayerImage(definition.layers.shirt),
        loadLayerImage(definition.layers.lines),
      ]);

      return await runSerializedComposition(async () => {
        const alreadyComposed = composedAvatarCache.get(cacheKey);
        if (alreadyComposed) {
          return alreadyComposed;
        }

        const canvases = getSharedCanvases();
        if (!canvases) {
          return { src: STATIC_FALLBACK_AVATAR_SRC, isFallback: true };
        }

        const { mainCanvas, mainCtx, scratchCanvas, scratchCtx } = canvases;

        mainCtx.globalCompositeOperation = 'source-over';
        mainCtx.clearRect(0, 0, LAYERED_AVATAR_CANVAS_SIZE, LAYERED_AVATAR_CANVAS_SIZE);

        // 1. Background circle
        drawTintedLayer(scratchCtx, bgImg, colors.background);
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 2. Skin (head stays unclipped so it protrudes above the circular frame)
        drawTintedLayer(scratchCtx, skinImg, colors.skin);
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 3. Shirt (clipped to background circle alpha so no stray shirt pixels leak outside)
        drawTintedLayer(scratchCtx, shirtImg, colors.shirt, bgImg);
        mainCtx.drawImage(scratchCanvas, 0, 0);

        // 4. Ink lines (rendered unmodified on top to preserve crisp black line art)
        mainCtx.drawImage(
          linesImg,
          LAYERED_AVATAR_OFFSET_X,
          LAYERED_AVATAR_OFFSET_Y,
          LAYERED_AVATAR_SOURCE_WIDTH,
          LAYERED_AVATAR_SOURCE_HEIGHT
        );

        const pngBlob = await canvasToPngBlob(mainCanvas);
        if (!pngBlob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
          return { src: STATIC_FALLBACK_AVATAR_SRC, isFallback: true };
        }

        const blobUrl = URL.createObjectURL(pngBlob);
        const result: ComposedAvatarResult = { src: blobUrl, isFallback: false };
        composedAvatarCache.set(cacheKey, result);
        return result;
      });
    } catch {
      // Fall back to static avatar-01 if any layer fails to load (do not permanently poison cache)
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
