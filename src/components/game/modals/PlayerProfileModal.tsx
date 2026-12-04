import React from "react";
import { EyeOff, User as UserIcon } from "lucide-react";
import CinematicModal from "../CinematicModal";
import { useAppTranslation } from "../../../i18n/useAppTranslation";
import PlayerAvatar, { isIllustratedAvatar } from "../../avatar/PlayerAvatar";

interface PlayerProfileModalProps {
  isOpen: boolean;
  playerToRender: {
    id: string;
    name: string;
    avatar?: string;
    persistentId?: string;
  } | null;
  isSelf: boolean;
  alreadyVoted: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onToggleBlock: () => void;
  onToggleVoteKick: () => void;
}

export default function PlayerProfileModal({
  isOpen,
  playerToRender,
  isSelf,
  alreadyVoted,
  isBlocked,
  onClose,
  onToggleBlock,
  onToggleVoteKick,
}: PlayerProfileModalProps) {
  const { t, isRTL } = useAppTranslation("modals");

  return (
    <CinematicModal
      isOpen={isOpen}
      onClose={onClose}
      titleType="profile"
      titleText={t("titles.profile")}
      arabicDisplay={isRTL}
    >
      {playerToRender ? (
        <>
          {/* Avatar Frame matching Start Screen Dimensions */}
          <div className={`w-[96px] h-[96px] [@media(min-height:600px)]:w-36 [@media(min-height:600px)]:h-36 sm:w-40 sm:h-40 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4 relative select-none shrink-0 ${
            isIllustratedAvatar(playerToRender.avatar)
              ? "overflow-visible"
              : "bg-[#ECEBFC] border-2 border-white/80"
          }`}>
            <PlayerAvatar
              avatar={playerToRender.avatar}
              fallback="👤"
              frameColorClass="text-[#02142E]"
              emojiClassName="text-[60px] [@media(min-height:600px)]:text-[88px] sm:text-[104px] leading-none mb-0.5"
            />
          </div>

          {/* Player Name Card */}
          <div className="w-full">
            <h3
              id="profile-modal-name"
              dir="auto"
              className="text-[18px] sm:text-[22px] font-black text-[#2E2882] leading-snug tracking-tight mb-3 sm:mb-4 text-center truncate px-2"
            >
              <bdi dir="auto">{playerToRender.name}</bdi>
            </h3>
          </div>

          {isSelf ? (
            <div
              dir={isRTL ? "rtl" : "ltr"}
              className="py-3 px-4 bg-white rounded-[18px] border border-[#4F46E5]/10 text-center text-[#4F46E5] font-extrabold text-sm"
            >
              {t("profile.selfAccount")}
            </div>
          ) : (
            <div
              dir={isRTL ? "rtl" : "ltr"}
              className="flex flex-col gap-2.5 sm:gap-3 w-full animate-in fade-in slide-in-from-bottom-2 duration-300"
            >
              {/* Block / Unblock Action Button (Mute) */}
              <div>
                <button
                  id="profile-modal-block-btn"
                  onClick={() => {
                    onToggleBlock();
                    onClose();
                  }}
                  style={!isRTL ? { fontFamily: "'Fredoka', 'Inter', sans-serif" } : undefined}
                  className={`modal-action-button w-full py-[14px] sm:py-[16px] px-4 font-black text-sm sm:text-base cursor-pointer flex items-center justify-center uppercase tracking-wide gap-2.5 select-none ${
                    isBlocked
                      ? "modal-action-primary bg-[#38BDF8] text-white hover:bg-[#0EA5E9]"
                      : "modal-action-danger bg-[#FB923C] text-white hover:bg-[#EA580C]"
                  }`}
                >
                  <EyeOff className="w-5 h-5" />
                  {isBlocked ? t("profile.unblock") : t("profile.block")}
                </button>
              </div>

              {/* Votekick Action Button */}
              <div>
                <button
                  id="profile-modal-kick-btn"
                  onClick={() => {
                    onToggleVoteKick();
                    onClose();
                  }}
                  style={!isRTL ? { fontFamily: "'Fredoka', 'Inter', sans-serif" } : undefined}
                  className={`modal-action-button w-full py-[14px] sm:py-[16px] px-4 font-black text-sm sm:text-base cursor-pointer flex items-center justify-center uppercase tracking-wide gap-2.5 select-none ${
                    alreadyVoted
                      ? "modal-action-primary bg-[#38BDF8] text-white hover:bg-[#0EA5E9]"
                      : "modal-action-danger bg-[#FB923C] text-white hover:bg-[#EA580C]"
                  }`}
                >
                  <UserIcon className="w-5 h-5" />
                  {alreadyVoted ? t("profile.removeVote") : t("profile.votekick")}
                </button>
              </div>
            </div>
          )}
        </>
      ) : null}
    </CinematicModal>
  );
}
