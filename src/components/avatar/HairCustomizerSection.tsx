import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useAppTranslation } from '../../i18n/useAppTranslation';
import {
  HAIR_NEUTRAL_HEAD_SRC,
  HAIR_PALETTE,
  HairCatalogItem,
  getOrderedHairCatalog,
  resolveHairColor,
} from './hairCatalog';
import { getOrComposeHairThumbnailFallback } from './avatarLayerComposer';

interface HairCustomizerSectionProps {
  selectedHairCode: string;
  selectedHairColorIdx: number;
  onSelectHair: (hairCode: string) => void;
  onSelectHairColor: (colorIdx: number) => void;
}

let cachedCssMaskSupport: boolean | null = null;

function supportsCssMaskImage(): boolean {
  if (cachedCssMaskSupport !== null) {
    return cachedCssMaskSupport;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return true;
  }
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    cachedCssMaskSupport =
      CSS.supports('mask-image', 'url("a")') ||
      CSS.supports('-webkit-mask-image', 'url("a")');
    return cachedCssMaskSupport;
  }
  const probe = document.createElement('div');
  cachedCssMaskSupport =
    'maskImage' in probe.style || 'webkitMaskImage' in probe.style;
  return cachedCssMaskSupport;
}

interface HairThumbnailCardProps {
  item: HairCatalogItem;
  index: number;
  isSelected: boolean;
  hairColor: string;
  label: string;
  maskSupported: boolean;
  onSelect: () => void;
}

const HairFallbackLayer: React.FC<{
  item: HairCatalogItem;
  hairColor: string;
}> = ({ item, hairColor }) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getOrComposeHairThumbnailFallback(item, hairColor).then((result) => {
      if (!cancelled) {
        setSrc(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [item, hairColor]);

  if (!src) return null;

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      loading="lazy"
      className="absolute inset-0 w-full h-full object-contain"
    />
  );
};

const HairThumbnailCard: React.FC<HairThumbnailCardProps> = ({
  item,
  index,
  isSelected,
  hairColor,
  label,
  maskSupported,
  onSelect,
}) => {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  // Load initial visible rows immediately; defer off-screen rows until scrolled near viewport
  const [shouldLoadAssets, setShouldLoadAssets] = useState<boolean>(
    index < 9 || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (shouldLoadAssets) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoadAssets(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadAssets(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoadAssets]);

  const fillMaskStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!item.fillSrc || !shouldLoadAssets || !maskSupported) {
      return undefined;
    }
    const maskUrl = `url("${item.fillSrc}")`;
    return {
      backgroundColor: hairColor,
      maskImage: maskUrl,
      WebkitMaskImage: maskUrl,
      maskSize: '100% 100%',
      WebkitMaskSize: '100% 100%',
      maskPosition: 'center',
      WebkitMaskPosition: 'center',
      maskRepeat: 'no-repeat',
      WebkitMaskRepeat: 'no-repeat',
    };
  }, [item.fillSrc, hairColor, shouldLoadAssets, maskSupported]);

  return (
    <button
      ref={cardRef}
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={isSelected}
      onClick={onSelect}
      className={`aspect-square w-full rounded-2xl relative overflow-hidden cursor-pointer transition-transform active:scale-95 ${
        isSelected
          ? 'bg-[#F0F9FF] ring-[3px] ring-[#38BDF8] ring-offset-2 ring-offset-[#ECEBFC] border-2 border-[#38BDF8] scale-[1.02] shadow-md'
          : 'bg-white border-2 border-[#2E2882]/15 hover:border-[#38BDF8]/50'
      }`}
    >
      {/* Shared 512x647 aligned thumbnail stage; width 96% + top 3% ensures head and tall hair never clip */}
      <div className="pointer-events-none select-none absolute left-1/2 top-[3%] -translate-x-1/2 w-[96%] aspect-[512/647]">
        {/* Base neutral head silhouette (512x647) */}
        <img
          src={HAIR_NEUTRAL_HEAD_SRC}
          alt=""
          draggable={false}
          decoding="async"
          loading="lazy"
          className="absolute inset-0 w-full h-full object-contain"
        />

        {/* Hair fill + ink layers (491x647 placed at X=10, Y=0 inside 512x647) */}
        {shouldLoadAssets && (item.fillSrc || item.linesSrc) && (
          maskSupported ? (
            <>
              {item.fillSrc && (
                <div
                  aria-hidden="true"
                  className="absolute left-[1.953125%] top-0 w-[95.8984375%] h-full"
                  style={fillMaskStyle}
                />
              )}
              {item.linesSrc && (
                <img
                  src={item.linesSrc}
                  alt=""
                  draggable={false}
                  decoding="async"
                  loading="lazy"
                  className="absolute left-[1.953125%] top-0 w-[95.8984375%] h-full object-contain"
                />
              )}
            </>
          ) : (
            <HairFallbackLayer item={item} hairColor={hairColor} />
          )
        )}
      </div>
    </button>
  );
};

const HAIR_COLOR_KEYS = [
  '00', '01', '02', '03', '04',
  '05', '06', '07', '08', '09',
  '10', '11', '12', '13', '14',
] as const;

export default function HairCustomizerSection({
  selectedHairCode,
  selectedHairColorIdx,
  onSelectHair,
  onSelectHairColor,
}: HairCustomizerSectionProps) {
  const { t } = useAppTranslation('lobby');
  const translateDynamic = t as unknown as (
    key: string,
    options?: { defaultValue?: string }
  ) => string;
  const hairCatalog = useMemo(() => getOrderedHairCatalog(), []);
  const maskSupported = useMemo(() => supportsCssMaskImage(), []);
  const activeHairColor = resolveHairColor(selectedHairColorIdx);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3 overflow-hidden">
      {/* Horizontal Finger-Scrollable Hair Color Row */}
      <div
        role="group"
        aria-label={t('customizer.hairColorBarAria')}
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar shrink-0 px-1 py-1.5 touch-pan-x"
      >
        {HAIR_PALETTE.map((colorHex, idx) => {
          const isSelected = idx === selectedHairColorIdx;
          const colorKey = HAIR_COLOR_KEYS[idx];
          const colorName = colorKey
            ? t(`customizer.hairColors.${colorKey}`)
            : colorHex;

          return (
            <button
              key={`hair-color-${idx}`}
              type="button"
              aria-label={t('customizer.hairColorOptionAria', {
                index: idx + 1,
                colorName,
              })}
              title={colorName}
              aria-pressed={isSelected}
              onClick={() => onSelectHairColor(idx)}
              style={{ backgroundColor: colorHex }}
              className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-2xl cursor-pointer transition-transform active:scale-95 relative flex items-center justify-center ${
                isSelected
                  ? 'ring-[3px] ring-[#38BDF8] ring-offset-2 ring-offset-[#ECEBFC] border-[3px] border-white scale-[1.03] shadow-md'
                  : 'border-2 border-[#2E2882]/15 hover:scale-105'
              }`}
            >
              {isSelected && (
                <span className="w-5 h-5 rounded-full bg-white/90 text-[#0284C7] flex items-center justify-center shadow-xs">
                  <Check size={13} strokeWidth={3.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Vertically Scrollable 3-Column Hairstyle Grid */}
      <div
        role="group"
        aria-label={t('customizer.hairStylesAria')}
        className="flex-1 min-h-0 overflow-y-auto scrollable-content px-1 py-1.5 no-scrollbar touch-pan-y"
      >
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 content-start pb-1">
          {hairCatalog.map((item, idx) => {
            const label = translateDynamic(item.labelKey, {
              defaultValue: item.id,
            });
            return (
              <HairThumbnailCard
                key={item.code}
                item={item}
                index={idx}
                isSelected={item.code === selectedHairCode}
                hairColor={activeHairColor}
                label={label}
                maskSupported={maskSupported}
                onSelect={() => onSelectHair(item.code)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
