import React from 'react';

const ILLUSTRATED_AVATARS: Record<string, string> = {
  'avatar-01': '/assets/avatars/avatar-01.webp',
};

export function isIllustratedAvatar(avatar?: string): boolean {
  return Boolean(avatar && Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar));
}

export function getIllustratedAvatarSrc(avatar?: string): string | null {
  if (!avatar || !Object.prototype.hasOwnProperty.call(ILLUSTRATED_AVATARS, avatar)) {
    return null;
  }
  return ILLUSTRATED_AVATARS[avatar];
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
 * - For illustrated local WebP avatars (e.g. "avatar-01"), places an independent circular
 *   frame behind the image aligned to the artwork's embedded circle center (50%, 53.5%)
 *   with overflow-visible so the protruding head stays intact and covers the top rim.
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
  const src = getIllustratedAvatarSrc(avatar);

  if (src) {
    return (
      <div className={`relative overflow-visible select-none ${className}`}>
        {/* Independent circular frame layered behind the character */}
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

        {/* Character WebP layered above the frame; (50%, 53.5%) aligns to frame center (50%, 50%) */}
        <img
          src={src}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none select-none z-10"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: '101.5%',
            height: '101.5%',
            maxWidth: 'none',
            transform: 'translate(-50%, -53.5%)',
          }}
        />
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
