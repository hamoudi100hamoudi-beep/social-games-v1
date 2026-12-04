import React, { useMemo, useState } from 'react';
import { ChevronLeft, Circle, Shirt, User, Scissors, Check } from 'lucide-react';
import { useAppTranslation } from '../../i18n/useAppTranslation';
import PlayerAvatar from './PlayerAvatar';
import HairCustomizerSection from './HairCustomizerSection';
import {
  BG_PALETTE,
  DEFAULT_LAYERED_INDICES,
  LayeredAvatarIndices,
  SHIRT_PALETTE,
  SKIN_PALETTE,
  parseLayeredAvatarId,
  serializeLayeredAvatarId,
} from './avatarLayerComposer';

type CustomizerTab = 'background' | 'shirt' | 'skin' | 'hair';

export interface AvatarCustomizerScreenProps {
  initialAvatar: string;
  onBack: () => void;
  onApply: (serializedAvatarId: string) => void;
}

export default function AvatarCustomizerScreen({
  initialAvatar,
  onBack,
  onApply,
}: AvatarCustomizerScreenProps) {
  const { t, isRTL } = useAppTranslation('lobby');

  const [indices, setIndices] = useState<LayeredAvatarIndices>(() => {
    return parseLayeredAvatarId(initialAvatar) ?? { ...DEFAULT_LAYERED_INDICES };
  });

  const [activeTab, setActiveTab] = useState<CustomizerTab>('background');

  const previewAvatarId = useMemo(
    () => serializeLayeredAvatarId(indices),
    [indices]
  );

  const tabs: ReadonlyArray<{
    id: CustomizerTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'background',
      label: t('customizer.tabs.background'),
      icon: <Circle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" strokeWidth={2.6} />,
    },
    {
      id: 'shirt',
      label: t('customizer.tabs.shirt'),
      icon: <Shirt className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" strokeWidth={2.6} />,
    },
    {
      id: 'skin',
      label: t('customizer.tabs.skin'),
      icon: <User className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" strokeWidth={2.6} />,
    },
    {
      id: 'hair',
      label: t('customizer.tabs.hair'),
      icon: <Scissors className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" strokeWidth={2.6} />,
    },
  ];

  const activePalette =
    activeTab === 'background'
      ? BG_PALETTE
      : activeTab === 'shirt'
        ? SHIRT_PALETTE
        : SKIN_PALETTE;

  const selectedColorIndex =
    activeTab === 'background'
      ? indices.bgIdx
      : activeTab === 'shirt'
        ? indices.shirtIdx
        : indices.skinIdx;

  const handleSelectColor = (colorIndex: number) => {
    setIndices((prev) => {
      if (activeTab === 'background') {
        return { ...prev, bgIdx: colorIndex };
      }
      if (activeTab === 'shirt') {
        return { ...prev, shirtIdx: colorIndex };
      }
      if (activeTab === 'skin') {
        return { ...prev, skinIdx: colorIndex };
      }
      return prev;
    });
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-start pt-2 sm:pt-4 px-3 sm:px-5 pb-0 sm:pb-5 z-10 w-full max-w-md mx-auto overflow-hidden min-h-0">
      {/* Header Row */}
      <div className="w-full flex items-center justify-between relative px-1 shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('customizer.backAria')}
          title={t('customizer.backAria')}
          className="w-10 h-10 bg-white hover:bg-slate-100 rounded-full flex items-center justify-center text-[#2E2882] active:scale-90 transition-transform shadow-md cursor-pointer border border-[#2E2882]/10 z-20"
        >
          <ChevronLeft size={20} strokeWidth={4} />
        </button>

        <h1
          dir={isRTL ? 'rtl' : 'ltr'}
          className="text-lg sm:text-xl font-black text-white tracking-wide text-center px-12 truncate"
        >
          {t('customizer.title')}
        </h1>

        <div className="w-10 h-10 pointer-events-none invisible shrink-0" />
      </div>

      {/* Top Large Avatar Preview Stage */}
      <div className="w-full flex items-center justify-center pt-6 pb-4 sm:pt-7 sm:pb-5 shrink-0 overflow-visible">
        <div className="w-32 h-32 [@media(min-height:680px)]:w-36 [@media(min-height:680px)]:h-36 sm:w-44 sm:h-44 rounded-full flex items-center justify-center relative overflow-visible">
          <PlayerAvatar
            avatar={previewAvatarId}
            frameColorClass="text-[#02142E]"
          />
        </div>
      </div>

      {/* Clean Selection Card (Horizontally Scrollable Tabs + Active Section + Apply CTA) */}
      <div
        dir={isRTL ? 'rtl' : 'ltr'}
        className="w-full flex-1 min-h-0 bg-[#ECEBFC] rounded-t-[32px] sm:rounded-[32px] border-2 border-b-0 sm:border-b-2 border-white/70 flex flex-col p-4 sm:p-5 text-[#2E2882] shadow-xl overflow-hidden"
      >
        {/* Horizontal Scrollable Section Tabs (4 sections, zero icon/label shrinking on small phones) */}
        <div
          role="tablist"
          aria-label={t('customizer.title')}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 mb-3.5 sm:mb-4 px-0.5 py-0.5 touch-pan-x"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.97] select-none ${
                  isActive
                    ? 'bg-[#38BDF8] text-white border-2 border-[#0EA5E9] shadow-sm'
                    : 'bg-white text-[#2E2882]/85 border-2 border-[#2E2882]/10 hover:border-[#38BDF8]/50'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        {activeTab === 'hair' ? (
          <HairCustomizerSection
            selectedHairCode={indices.hairCode}
            selectedHairColorIdx={indices.hairColorIdx}
            onSelectHair={(hairCode) =>
              setIndices((prev) => ({ ...prev, hairCode }))
            }
            onSelectHairColor={(hairColorIdx) =>
              setIndices((prev) => ({ ...prev, hairColorIdx }))
            }
          />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto scrollable-content px-1 py-1.5 no-scrollbar">
            <div className="grid grid-cols-5 gap-2.5 sm:gap-3 content-start">
              {activePalette.map((colorHex, idx) => {
                const isSelected = idx === selectedColorIndex;
                return (
                  <button
                    key={`${activeTab}-${idx}`}
                    type="button"
                    aria-label={t('customizer.colorOptionAria', { index: idx + 1 })}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectColor(idx)}
                    style={{ backgroundColor: colorHex }}
                    className={`aspect-square w-full rounded-2xl cursor-pointer transition-transform active:scale-95 relative flex items-center justify-center ${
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
          </div>
        )}

        {/* Bottom Apply CTA */}
        <button
          type="button"
          onClick={() => onApply(previewAvatarId)}
          className="mt-3 sm:mt-4 shrink-0 w-full modal-action-button modal-action-primary select-none bg-[#38BDF8] hover:bg-[#0EA5E9] text-white h-12 sm:h-14 rounded-[22px] font-black text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{t('customizer.applyButton')}</span>
        </button>
      </div>
    </div>
  );
}
