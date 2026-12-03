import React, { useEffect, useState } from 'react';
import {
  ComposedAvatarResult,
  getCachedLayeredAvatar,
  getOrComposeLayeredAvatar,
  isLayeredAvatarId,
} from './avatarLayerComposer';

const ILLUSTRATED_AVATARS: Record<string, string> = {
  'avatar-01': '/assets/avatars/avatar-01.webp',
};

const STATIC_IMAGE_STYLE: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '101.5%',
  height: '101.5%',
  maxWidth: 'none',
  transform: 'translate(-50%, -53.5%)',
};

const LAYERED_IMAGE_STYLE: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  width: '96.5%',
  height: '96.5%',
  maxWidth: 'none',
  transform: 'translate(-50%, -52.05%)',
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
  emojiClassName?: string;
  emojiStyle?: React.CSSProperties;
}

/**
 * Unified Avatar Renderer:
 * - For static illustrated WebP avatars ("avatar-01"), preserves existing alignment (50%, 53.5%).
 * - For layered illustrated avatars ("avatar-01-layered"), uses the shared Canvas Blob URL cache
 *   with aligned (50%, 52.05%) geometry so the circle matches the frame and the head protrudes cleanly.
 * - For legacy/custom emojis, preserves existing text rendering without alteration.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatar,
  fallback = '👤',
  className = 'w-full h-full',
  frameColorClass = 'text-[#38BDF8]',
  emojiClassName = '',
  emojiStyle,
}) => {
  const isStaticIllustrated = Boolean(
    avatar && Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar)
  );
  const isLayered = isLayeredAvatarId(avatar);

  const cachedLayered = isLayered && avatar ? getCachedLayeredAvatar(avatar) : null;
  const [composedEntry, setComposedEntry] = useState<{
    key: string;
    result: ComposedAvatarResult;
  } | null>(null);

  useEffect(() => {
    if (!isLayered || !avatar || cachedLayered) {
      return;
    }

    let cancelled = false;
    getOrComposeLayeredAvatar(avatar).then((result) => {
      if (!cancelled) {
        setComposedEntry({ key: avatar, result });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [avatar, isLayered, cachedLayered]);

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
            r="47.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="5.2"
          />
        </svg>

        <img
          src={ILLUSTRATED_AVATARS[avatar]}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none select-none z-10"
          style={STATIC_IMAGE_STYLE}
        />
      </div>
    );
  }

  if (isLayered && avatar) {
    const activeResult =
      cachedLayered ?? (composedEntry?.key === avatar ? composedEntry.result : null);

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
            r="47.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="5.2"
          />
        </svg>

        {activeResult && (
          <img
            src={activeResult.src}
            alt=""
            draggable={false}
            decoding="async"
            className="pointer-events-none select-none z-10"
            style={activeResult.isFallback ? STATIC_IMAGE_STYLE : LAYERED_IMAGE_STYLE}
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
