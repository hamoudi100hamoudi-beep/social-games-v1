import { Play } from 'lucide-react';
import CinematicModal from '../game/CinematicModal';
import { getRoomConfig } from '../../types/game';
import { useAppTranslation } from '../../i18n/useAppTranslation';

interface RoomInfoModalProps {
  isOpen: boolean;
  selectedRoom: string | null;
  mode?: 'join' | 'view';
  playerCount?: number;
  roomStats?: Record<string, {
    count: number;
    max: number;
    winningScore: number;
    theme: string;
  }>;
  joinError?: string | null;
  onClose: () => void;
  onPlay?: () => void;
}

export default function RoomInfoModal({
  isOpen,
  selectedRoom,
  mode = 'join',
  playerCount,
  roomStats,
  joinError = null,
  onClose,
  onPlay,
}: RoomInfoModalProps) {
  const { t, isRTL } = useAppTranslation('lobby');
  const { t: tModals } = useAppTranslation('modals');
  const labelStyleClass = isRTL
    ? 'text-[#8C8AA7] text-xs sm:text-sm font-black mb-1'
    : 'text-[#8C8AA7] text-xs sm:text-sm font-black uppercase tracking-wider mb-1';

  return (
    <CinematicModal
      isOpen={isOpen}
      onClose={onClose}
      titleType="report"
      titleText={tModals('titles.info')}
      titleTextColor="#38BDF8"
      titleStrokeColor="#0A1A38"
      titleHighlightColor="#E0F2FE"
      arabicDisplay={isRTL}
      buttons={
        mode === 'view'
          ? undefined
          : [
              {
                id: "room-info-play-btn",
                text: (
                  <span
                    dir={isRTL ? 'rtl' : 'ltr'}
                    className={`text-[#0A1A38] text-base sm:text-lg ${!isRTL ? 'font-bold tracking-wider' : 'font-black'}`}
                    style={!isRTL ? { fontFamily: "'Fredoka', 'Inter', sans-serif" } : undefined}
                  >
                    {t('roomInfo.play')}
                  </span>
                ),
                onClick: () => onPlay?.(),
                variant: "danger",
                className: "flex-1 select-none cursor-pointer border-0 bg-[#FFC801] text-[#0A1A38] hover:bg-[#F5B800] active:bg-[#EAB308] text-sm sm:text-base font-black py-[14px] sm:py-[16px] px-[14px] sm:px-[22px] rounded-full tracking-wide flex items-center justify-center gap-1.5 sm:gap-2.5 whitespace-nowrap shadow-[inset_0_3px_0_rgba(255,246,175,0.75),inset_0_-3px_0_rgba(194,95,0,0.58)] active:scale-95 transition-[transform,background-color] duration-100 ease-out",
                icon: <Play className="w-[17px] h-[17px]" fill="currentColor" strokeWidth={2.5} />,
              },
            ]
      }
    >
      {selectedRoom && (() => {
        const config = getRoomConfig(selectedRoom);
        const roomStat = roomStats?.[selectedRoom];
        const currentCount = roomStat?.count ?? playerCount ?? 0;
        const max = roomStat?.max ?? config.maxPlayers;
        const toWin = roomStat?.winningScore ?? config.winningScore;
        const roomDisplayName = config.tag ? `${config.name} ${config.tag}` : (config.name || selectedRoom);

        return (
          <div className="flex flex-col items-center w-full">
            <h3 dir="auto" className="text-xl sm:text-2xl font-black text-[#2E2882] mb-5 sm:mb-6 text-center leading-tight">
              {roomDisplayName}
            </h3>

            {mode !== 'view' && joinError && (
              <div
                dir={isRTL ? 'rtl' : 'ltr'}
                className="mb-4 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl text-center"
              >
                {joinError}
              </div>
            )}

            <div
              dir={isRTL ? 'rtl' : 'ltr'}
              className="grid grid-cols-2 w-full rounded-2xl bg-white/60 border border-white/80 overflow-hidden mb-2"
            >
              <div className="text-center flex flex-col items-center justify-center min-w-0 py-3.5 sm:py-4 px-2 border-e border-[#2E2882]/10">
                <div className={labelStyleClass}>{t('roomInfo.players')}</div>
                <div dir="ltr" className="text-[#2E2882] font-black text-lg sm:text-xl leading-tight">
                  {currentCount}/{max}
                </div>
              </div>
              <div className="text-center flex flex-col items-center justify-center min-w-0 py-3.5 sm:py-4 px-2">
                <div className={labelStyleClass}>{t('roomInfo.toWin')}</div>
                <div dir={isRTL ? 'rtl' : 'ltr'} className="text-[#FB923C] font-black text-lg sm:text-xl leading-tight">
                  {config.isFreeDraw ? t('roomInfo.open') : t('roomInfo.points', { count: toWin })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </CinematicModal>
  );
}
