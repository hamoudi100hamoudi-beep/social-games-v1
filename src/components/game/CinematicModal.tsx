import React from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";
import GameTitle from "./GameTitle";
import { useAppTranslation } from "../../i18n/useAppTranslation";

// 🎬 High-performance animation variants for low-end devices
export const cinematicCardVariants: any = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.2, // Fast, non-blocking ease-out instead of heavy physics
      ease: "easeOut"
    },
  },
  exit: {
    scale: 0.95,
    opacity: 0,
    transition: {
      duration: 0.15,
      ease: "easeIn",
    },
  },
};

export const cinematicItemVariants: any = {
  hidden: { opacity: 0, y: 5 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.15,
      ease: "easeOut",
    },
  },
};

export interface CinematicModalButton {
  id: string;
  text: React.ReactNode;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  variant?: "primary" | "secondary" | "danger" | "neutral" | "custom";
  className?: string; // For completely customizable or stateful button overrides (like Block/Unblock toggle styling)
  icon?: React.ReactNode;
}

export interface CinematicModalProps {
  isOpen: boolean;
  onClose?: () => void;
  titleType: "skip" | "exit" | "disconnected" | "report" | "profile" | "inactive";
  titleText: string;
  arabicDisplay?: boolean;
  children?: React.ReactNode;
  buttons?: CinematicModalButton[];
  maxWidthClass?: string;
  overlayClassName?: string;
  titleTextColor?: string;
  titleStrokeColor?: string;
  titleHighlightColor?: string;
}

export default function CinematicModal({
  isOpen,
  onClose,
  titleType,
  titleText,
  arabicDisplay = false,
  children,
  buttons,
  maxWidthClass,
  overlayClassName,
  titleTextColor,
  titleStrokeColor,
  titleHighlightColor,
}: CinematicModalProps) {
  const { t, isRTL } = useAppTranslation('common');
  // 🛡️ Prevent instant closure caused by click bubbling or pointer release from the gesture that opened the modal
  const openTimeRef = React.useRef(0);
  const backdropPointerDownRef = React.useRef(false);

  React.useEffect(() => {
    if (isOpen) {
      openTimeRef.current = Date.now();
      backdropPointerDownRef.current = false;
    }
  }, [isOpen]);

  // Translate the titleType to standard cartoon classes defined in CSS
  const getTitleClass = () => {
    switch (titleType) {
      case "skip":
        return "cartoon-title-skip";
      case "exit":
      case "disconnected":
        return "cartoon-title-exit";
      case "report":
        return "cartoon-title-report";
      case "profile":
        return "cartoon-title-profile";
      case "inactive":
        return "cartoon-title-inactive";
      default:
        return "cartoon-title-skip";
    }
  };

  // Helper to map color variants of our unified 3D modal action buttons
  const getButtonStyles = (btn: CinematicModalButton) => {
    const base =
      "modal-action-button flex-1 select-none cursor-pointer text-sm sm:text-base font-black py-[14px] sm:py-[16px] px-[14px] sm:px-[22px] tracking-wide flex items-center justify-center gap-1.5 sm:gap-2.5 whitespace-nowrap";

    if (btn.className) {
      return `modal-action-button ${btn.className}`;
    }

    switch (btn.variant) {
      case "primary":
        // Light blue key-player (Yes skip / general action)
        return `${base} modal-action-primary bg-[#38BDF8] text-white hover:bg-[#0EA5E9]`;
      case "secondary":
        // Lavender grey/soft gloss (The standard beautiful "NO" styling)
        return `${base} modal-action-secondary bg-[#ECEBFC] text-[#8C8AA7] hover:bg-[#D9D6F7]`;
      case "danger":
        // Vibrant warning orange/red for reporting or permanent exits and votes
        return `${base} modal-action-danger bg-[#FB923C] text-white hover:bg-[#EA580C]`;
      case "neutral":
        // Playful general active button (Indigo/Purple for OK return trigger etc.)
        return `${base} modal-action-neutral bg-[#818CF8] text-white hover:bg-[#6366F1]`;
      default:
        return `${base} modal-action-secondary bg-[#ECEBFC] text-[#8C8AA7] hover:bg-[#D9D6F7]`;
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="cinematic-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={`fixed inset-0 z-[9999] flex items-center justify-center ${overlayClassName || "bg-slate-900/80"}`}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              backdropPointerDownRef.current = true;
            }
          }}
          onClick={(e) => {
            if (
              e.target === e.currentTarget &&
              backdropPointerDownRef.current &&
              Date.now() - openTimeRef.current > 300 &&
              onClose
            ) {
              backdropPointerDownRef.current = false;
              onClose();
            }
          }}
        >
          <motion.div
            key="cinematic-modal-card"
            variants={cinematicCardVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            style={{ willChange: "transform, opacity" }}
            className={`cinematic-modal-card bg-[#ECEBFC] pt-5 pb-5 px-5 sm:pt-7 sm:pb-7 sm:px-8 rounded-[28px] sm:rounded-[36px] w-[88%] max-w-[380px] sm:max-w-[460px] min-h-[340px] sm:min-h-[440px] h-auto max-h-[85dvh] overflow-y-auto no-scrollbar text-center relative border-2 border-white/60 flex flex-col justify-between pointer-events-auto ${maxWidthClass || ""}`}
          >
            {/* Minimalist Top Corner Close Button */}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 text-[#8C8AA7] hover:text-[#5E5B7A] transition-all duration-150 active:scale-90 cursor-pointer z-20 p-1"
                aria-label={t('actions.close')}
              >
                <X className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3]" />
              </button>
            )}

            {/* Structured Top Header Tier */}
            <motion.div
              variants={cinematicItemVariants}
              className="relative select-none mb-1 sm:mb-2 mx-auto py-1 px-2 flex justify-center w-full shrink-0"
            >
              <GameTitle
                text={titleText}
                type={titleType}
                className={arabicDisplay ? "text-[27px] sm:text-[34px]" : "text-[25px] sm:text-[32px]"}
                arabicDisplay={arabicDisplay}
                textColor={titleTextColor}
                strokeColor={titleStrokeColor}
                highlightColor={titleHighlightColor}
              />
            </motion.div>

            {/* Main Center Body Tier (Flex-1 ensures perfect vertical alignment across all modals) */}
            <motion.div
              variants={cinematicItemVariants}
              className="w-full text-center flex-1 flex flex-col justify-center items-center min-h-0 py-1 sm:py-2 my-auto"
            >
              {children}
            </motion.div>

            {/* Bottom Buttons Tier (Pinned consistently at the base of the card) */}
            {buttons && buttons.length > 0 && (
              <motion.div
                variants={cinematicItemVariants}
                className="flex items-center gap-2.5 sm:gap-3 w-full mt-auto pt-3 sm:pt-4 shrink-0"
              >
                {buttons.map((btn) => (
                  <button
                    key={btn.id}
                    id={btn.id}
                    onClick={btn.onClick}
                    className={getButtonStyles(btn)}
                    style={!isRTL && !arabicDisplay ? { fontFamily: "'Fredoka', 'Inter', sans-serif" } : undefined}
                  >
                    {btn.icon}
                    {btn.text}
                  </button>
                ))}
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
