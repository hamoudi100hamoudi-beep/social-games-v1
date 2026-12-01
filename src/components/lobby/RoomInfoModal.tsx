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
    ? 'text-[#5C5880] text-[15px] sm:text-[17px] font-black mb-1.5'
    : 'text-[#5C5880] text-[15px] sm:text-[17px] font-black uppercase tracking-wider mb-1.5';

  return (
    <CinematicModal
      isOpen={isOpen}
      onClose={onClose}
      titleType="report"
      titleText={tModals('titles.info')}
      titleTextColor="#FFC801"
      titleStrokeColor="#0A1A38"
      titleHighlightColor="#FFF0A3"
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
                className: "modal-action-gold flex-1 select-none cursor-pointer bg-[#FFC801] text-[#0A1A38] hover:bg-[#F5B800] active:bg-[#EAB308] text-sm sm:text-base font-black py-[14px] sm:py-[16px] px-[14px] sm:px-[22px] tracking-wide flex items-center justify-center gap-1.5 sm:gap-2.5 whitespace-nowrap",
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
            <h3 dir="auto" className="text-[22px] sm:text-[26px] font-black text-[#2E2882] mb-5 sm:mb-6 text-center leading-tight">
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
              className="grid grid-cols-2 w-full gap-4 py-1 mb-2"
            >
              <div className="text-center flex flex-col items-center justify-center min-w-0 px-2">
                <div className={labelStyleClass}>{t('roomInfo.players')}</div>
                <div dir="ltr" className="text-[#2E2882] font-black text-xl sm:text-2xl leading-tight">
                  {currentCount}/{max}
                </div>
              </div>
              <div className="text-center flex flex-col items-center justify-center min-w-0 px-2">
                <div className={labelStyleClass}>{t('roomInfo.toWin')}</div>
                <div dir={isRTL ? 'rtl' : 'ltr'} className="text-[#F97316] font-black text-xl sm:text-2xl leading-tight">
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
