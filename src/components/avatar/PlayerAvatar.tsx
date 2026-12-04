import React, { useEffect, useRef, useState } from 'react';
import {
  ComposedAvatarResult,
  getCachedLayeredAvatar,
  getOrComposeLayeredAvatar,
  isLayeredAvatarId,
  releaseComposedAvatarUrl,
  retainComposedAvatarUrl,
} from './avatarLayerComposer';

const ILLUSTRATED_AVATARS: Record<string, string> = {
  'avatar-01': '/assets/avatars/avatar-01.webp',
};

const STATIC_IMAGE_STYLE_THIN: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '104.2%',
  height: '104.2%',
  maxWidth: 'none',
  transform: 'translate(-50%, -53.5%)',
};

const LAYERED_IMAGE_STYLE_THIN: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '99.5%',
  height: 'auto',
  maxWidth: 'none',
  transform: 'translate(-50%, -62.05%)',
};

const STATIC_IMAGE_STYLE_PODIUM: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '101.5%',
  height: '101.5%',
  maxWidth: 'none',
  transform: 'translate(-50%, -53.5%)',
};

const LAYERED_IMAGE_STYLE_PODIUM: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '96.5%',
  height: 'auto',
  maxWidth: 'none',
  transform: 'translate(-50%, -62.05%)',
};

export function isIllustratedAvatar(avatar?: string): boolean {
  return Boolean(
    avatar &&
      (Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar) ||
        isLayeredAvatarId(avatar))
  );
}

export function getIllustratedAvatarSrc(avatar?: string): string | null {
  if (!avatar) return null;
  if (Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar)) {
    return ILLUSTRATED_AVATARS[avatar];
  }
  if (isLayeredAvatarId(avatar)) {
    return getCachedLayeredAvatar(avatar)?.src ?? null;
  }
  return null;
}

interface PlayerAvatarProps {
  avatar?: string;
  fallback?: React.ReactNode;
  className?: string;
  frameColorClass?: string;
  frameVariant?: 'thin' | 'podium';
  emojiClassName?: string;
  emojiStyle?: React.CSSProperties;
}

/**
 * Unified Avatar Renderer:
 * - For static illustrated WebP avatars ("avatar-01"), preserves existing alignment (50%, 53.5%).
 * - For layered illustrated avatars ("avatar-01-layered", "a1:XX-YY-ZZ", or "a1:XX-YY-ZZ-HR-HC"),
 *   uses the shared Canvas Blob URL cache with double-buffered swapping so changes never flicker.
 * - For legacy/custom emojis, preserves existing text rendering without alteration.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatar,
  fallback = '👤',
  className = 'w-full h-full',
  frameColorClass = 'text-[#02142E]',
  frameVariant = 'thin',
  emojiClassName = '',
  emojiStyle,
}) => {
  const isPodiumFrame = frameVariant === 'podium';
  const staticStyle = isPodiumFrame ? STATIC_IMAGE_STYLE_PODIUM : STATIC_IMAGE_STYLE_THIN;
  const layeredStyle = isPodiumFrame ? LAYERED_IMAGE_STYLE_PODIUM : LAYERED_IMAGE_STYLE_THIN;
  const ringRadius = isPodiumFrame ? 47.4 : 48.3;
  const ringStrokeWidth = isPodiumFrame ? 5.2 : 3.4;

  const isStaticIllustrated = Boolean(
    avatar && Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar)
  );
  const isLayered = isLayeredAvatarId(avatar);

  const cachedLayered = isLayered && avatar ? getCachedLayeredAvatar(avatar) : null;

  const [targetEntry, setTargetEntry] = useState<{
    key: string;
    result: ComposedAvatarResult;
  } | null>(() => (cachedLayered && avatar ? { key: avatar, result: cachedLayered } : null));

  const [displayedResult, setDisplayedResult] = useState<ComposedAvatarResult | null>(
    () => cachedLayered
  );

  const targetImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!isLayered || !avatar) {
      return;
    }

    if (cachedLayered) {
      setTargetEntry((prev) =>
        prev?.key === avatar && prev.result.src === cachedLayered.src
          ? prev
          : { key: avatar, result: cachedLayered }
      );
      return;
    }

    let cancelled = false;
    getOrComposeLayeredAvatar(avatar).then((result) => {
      if (!cancelled) {
        setTargetEntry({ key: avatar, result });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [avatar, isLayered, cachedLayered]);

  const activeTarget = cachedLayered ?? targetEntry?.result ?? null;

  useEffect(() => {
    const imgEl = targetImgRef.current;
    if (
      activeTarget &&
      imgEl &&
      imgEl.complete &&
      imgEl.naturalWidth > 0 &&
      displayedResult?.src !== activeTarget.src
    ) {
      setDisplayedResult(activeTarget);
    }
  }, [activeTarget, displayedResult]);

  const activeDisplayedSrc =
    isLayered && displayedResult && !displayedResult.isFallback ? displayedResult.src : null;
  const activeTargetSrc =
    isLayered && activeTarget && !activeTarget.isFallback ? activeTarget.src : null;

  useEffect(() => {
    if (!activeDisplayedSrc) return;
    retainComposedAvatarUrl(activeDisplayedSrc);
    return () => {
      releaseComposedAvatarUrl(activeDisplayedSrc);
    };
  }, [activeDisplayedSrc]);

  useEffect(() => {
    if (!activeTargetSrc) return;
    retainComposedAvatarUrl(activeTargetSrc);
    return () => {
      releaseComposedAvatarUrl(activeTargetSrc);
    };
  }, [activeTargetSrc]);

  if (isStaticIllustrated && avatar) {
    return (
      <div className={`relative overflow-visible select-none ${className}`}>
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible transition-colors duration-200 ${frameColorClass}`}
        >
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            stroke="currentColor"
            strokeWidth={ringStrokeWidth}
          />
        </svg>

        <img
          src={ILLUSTRATED_AVATARS[avatar]}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none select-none z-10"
          style={staticStyle}
        />
      </div>
    );
  }

  if (isLayered && avatar) {
    const showUnderlying =
      displayedResult && (!activeTarget || displayedResult.src !== activeTarget.src);

    return (
      <div className={`relative overflow-visible select-none ${className}`}>
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible transition-colors duration-200 ${frameColorClass}`}
        >
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            stroke="currentColor"
            strokeWidth={ringStrokeWidth}
          />
        </svg>

        {showUnderlying && (
          <img
            key={displayedResult.src}
            src={displayedResult.src}
            alt=""
            draggable={false}
            decoding="sync"
            className="pointer-events-none select-none z-10"
            style={displayedResult.isFallback ? staticStyle : layeredStyle}
          />
        )}

        {activeTarget && (
          <img
            ref={targetImgRef}
            key={activeTarget.src}
            src={activeTarget.src}
            alt=""
            draggable={false}
            decoding="sync"
            onLoad={() => {
              setDisplayedResult((prev) =>
                prev?.src === activeTarget.src ? prev : activeTarget
              );
            }}
            className="pointer-events-none select-none z-10"
            style={activeTarget.isFallback ? staticStyle : layeredStyle}
          />
        )}
      </div>
    );
  }

  return (
    <span className={emojiClassName} style={emojiStyle}>
      {avatar || fallback}
    </span>
  );
};

export default PlayerAvatar;
