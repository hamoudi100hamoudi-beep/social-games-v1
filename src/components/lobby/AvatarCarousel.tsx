import { Palette } from 'lucide-react';
import { useAppTranslation } from '../../i18n/useAppTranslation';
import PlayerAvatar, { isIllustratedAvatar } from '../avatar/PlayerAvatar';

interface AvatarCarouselProps {
  selectedEmoji: string;
  isKeyboardOpen: boolean;
  onOpenCustomizer: () => void;
}

export default function AvatarCarousel({
  selectedEmoji,
  isKeyboardOpen,
  onOpenCustomizer,
}: AvatarCarouselProps) {
  const { t } = useAppTranslation('lobby');
  const isIllustrated = isIllustratedAvatar(selectedEmoji);

  return (
    <div className={`flex flex-col items-center w-full ${isKeyboardOpen ? 'gap-1.5' : 'gap-2'}`}>
      <div className="flex items-center justify-center w-full relative">
        <button
          type="button"
          onClick={onOpenCustomizer}
          aria-label={t('avatarCarousel.openCustomizerAria')}
          title={t('avatarCarousel.openCustomizerAria')}
          className="relative group cursor-pointer bg-transparent border-0 p-0 rounded-full focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
        >
          <div className={`rounded-full flex items-center justify-center hover:scale-105 transition-transform select-none relative ${
            isIllustrated
              ? 'overflow-visible'
              : 'bg-white border-4 border-[#38BDF8] shadow-md overflow-hidden'
          } ${
            isKeyboardOpen 
              ? "w-[92px] h-[92px]" 
              : "w-[96px] h-[96px] [@media(min-height:600px)]:w-36 [@media(min-height:600px)]:h-36 sm:w-40 sm:h-40"
          }`}>
            <PlayerAvatar
              avatar={selectedEmoji}
              frameColorClass="text-[#02142E]"
              emojiClassName={`leading-none flex items-center justify-center select-none ${
                isKeyboardOpen 
                  ? "text-[60px] translate-y-1" 
                  : "text-[60px] [@media(min-height:600px)]:text-[88px] sm:text-[104px] translate-y-1 sm:translate-y-2"
              }`}
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-full z-20">
               <Palette className="text-white" size={isKeyboardOpen ? 24 : 28} />
            </div>
          </div>
          {/* Small customizer palette badge */}
          <div className={`absolute -bottom-1 -right-1 bg-[#38BDF8] rounded-full border-2 border-white text-white shadow-md transition-all hover:scale-110 active:scale-95 z-30 ${isKeyboardOpen ? 'p-1.5' : 'p-2'}`}>
            <Palette size={isKeyboardOpen ? 14 : 16} strokeWidth={2.8} />
          </div>
        </button>
      </div>
    </div>
  );
}
