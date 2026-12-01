import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { IsolatedDrawingLayer } from "./IsolatedDrawingLayer";
import { ExperimentalWordOverlay } from "./ExperimentalWordOverlay";
import { ExperimentalHitOverlay, ExperimentalHitOverlayHandle } from "./ExperimentalHitOverlay";
import { ChoosingWordOverlay } from "./ChoosingWordOverlay";
import {
  Send,
  MessageSquare,
  AlertTriangle,
  Volume2,
  VolumeX,
  Info,
  X,
  User as UserIcon,
  UserMinus,
  Pencil,
  Copy,
  Check,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  FastForward,
} from "lucide-react";
import { useSocket } from "../SocketProvider";
import { motion, AnimatePresence } from "motion/react";
import { PlayersSidebar } from "../game/PlayersSidebar";
import { MiniBoardOverlay } from "../game/MiniBoardOverlay";
import { OverlayChatRoom, ChatMessage } from "../game/OverlayChatRoom";
import { GameActivityFeed, GameActivityMessage } from "../game/GameActivityFeed";
import { RoomConnectionStatusOverlay } from "../game/RoomConnectionStatusOverlay";
import CinematicModal from "../game/CinematicModal";
import SmoothTimer from "../game/SmoothTimer";
import ExitConfirmModal from "../game/modals/ExitConfirmModal";
import SkipConfirmModal from "../game/modals/SkipConfirmModal";
import ReportConfirmModal from "../game/modals/ReportConfirmModal";
import AfkWarningModal from "../game/modals/AfkWarningModal";
import PlayerProfileModal from "../game/modals/PlayerProfileModal";
import RoomAlertModals from "../game/modals/RoomAlertModals";
import RoomInfoModal from "../lobby/RoomInfoModal";
import { safeLocalStorage } from "../../utils/storage";
import { getPlayerIdentity } from "../../utils/playerAuth";
import { soundManager } from "../../utils/soundManager";
import { useRoomEventGate } from "../../hooks/useRoomEventGate";
import { getRoomConfig, type StructuredSystemEventMetadata } from "../../types/game";
import { useAppTranslation } from "../../i18n/useAppTranslation";

// 🧪 DIAGNOSTIC TEST: FULL DRAWING ISOLATION TEST
// Isolates drawing completely from all non-essential Game Room UI, modals, sound, and animations.
// Set to false or delete to cleanly remove this test mode.
export const FULL_DRAWING_ISOLATION_TEST = true;

interface GameRoomProps {
  nickname: string;
  room: string;
  avatar: string;
  onLeave?: () => void;
  justJoined?: boolean;
}

interface Message extends StructuredSystemEventMetadata {
  id: string;
  sender: string;
  senderId?: string;
  text: string;
  isSelf: boolean;
  type: "message" | "system" | "votekick_alert" | "warning";
  subType?: string;
  word?: string;
  avatar?: string;
  color?: string;
  voterName?: string;
  targetName?: string;
}

type PlayerSlot = {
  id: string;
  name: string;
  points: number | null;
  isCurrent: boolean;
  isEmpty?: boolean;
  avatar: string;
  wins?: number;
  isOffline?: boolean;
  persistentId?: string;
  isNew?: boolean;
};

interface HitNotification {
  id: string;
  name: string;
  isReport?: boolean;
}

// 🎬 2️⃣ Cinematic Flow & Stagger Animation Variants
const cinematicCardVariants = {
  hidden: { opacity: 0, scale: 0.94, y: 40 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.06,
      delayChildren: 0.05
    }
  },
  exit: {
    opacity: 0,
    scale: 0.94,
    y: -25,
    transition: {
      duration: 0.25,
      ease: [0.7, 0, 0.84, 0]
    }
  }
};

const cinematicItemVariants = {
  hidden: { opacity: 0, y: 15, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.4,
      ease: [0.16, 1, 0.3, 1]
    }
  }
};

export default function ExperimentalGameRoom({
  nickname,
  room,
  avatar,
  onLeave,
  justJoined,
}: GameRoomProps) {
  const { socket, isConnected, socketId } = useSocket();
  const { t: tEvents, isRTL } = useAppTranslation("events");
  const { t: tMiniBoard } = useAppTranslation("miniBoard");
  const [isCanvasSyncing, setIsCanvasSyncing] = useState(true);
  const [isInitialLoadingRoom, setIsInitialLoadingRoom] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const guessInputRef = React.useRef<HTMLInputElement>(null);
  const mainContainerRef = React.useRef<HTMLDivElement>(null);
  const iosKeyboardHeightCache = React.useRef<number>(350);
  const [maxViewportHeight, setMaxViewportHeight] = useState<number>(
    typeof window !== "undefined" ? window.innerHeight : 800,
  );
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const hasEmittedJoin = React.useRef(false);
  const [isRoomJoined, setIsRoomJoined] = useState(false);
  const [hasJoinedRoomOnce, setHasJoinedRoomOnce] = useState(false);
  const hasJoinedRoomOnceRef = React.useRef(false);
  useEffect(() => {
    hasJoinedRoomOnceRef.current = hasJoinedRoomOnce;
  }, [hasJoinedRoomOnce]);

  const [isProlongedDisconnect, setIsProlongedDisconnect] = useState(false);
  const [isJoinTimedOut, setIsJoinTimedOut] = useState(false);

  const joinAttemptRef = React.useRef(0);
  const joinTimeoutRef = React.useRef<any>(null);

  const [isAfkPopupOpen, setIsAfkPopupOpen] = useState(false);
  const [showReportConfirm, setShowReportConfirm] = useState(false);
  const [isMuted, setIsMuted] = useState(soundManager.getMuted());
  const [afkCountdown, setAfkCountdown] = useState(90);
  const lastActiveRef = React.useRef(Date.now());
  const afkCountdownIntervalRef = React.useRef<any>(null);

  const handleIHaveReturned = () => {
    setIsAfkPopupOpen(false);
    lastActiveRef.current = Date.now();
    socket?.emit("ping_activity");
  };

  const toggleMute = () => {
    const newMuted = soundManager.toggleMuted();
    setIsMuted(newMuted);
  };

  const { playerId: persistentPlayerId, reconnectSecret } = React.useMemo(() => {
    return getPlayerIdentity();
  }, []);

  const [gameState, setGameState] = useState<any>({
    status: "WAITING",
    currentDrawerId: null,
    currentWord: null,
    timeLeft: 0,
    wordOptions: [],
  });

  const gameStateRef = React.useRef(gameState);
  React.useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const [showCorrectAnimation, setShowCorrectAnimation] = useState(false);
  // 🛡️ Zero-re-render Hit Notification imperative ref to isolated component
  const hitOverlayRef = React.useRef<ExperimentalHitOverlayHandle>(null);

  const [showSkipConfirm, setShowSkipConfirm] = useState(false);

  // --- Free Draw Room Engine ---
  const roomConfig = getRoomConfig(room);
  const [isFreeDrawRoom, setIsFreeDrawRoom] = useState(Boolean(roomConfig?.isFreeDraw));
  const [activeDrawers, setActiveDrawers] = useState<string[]>([]);
  const [hasEnteredFreeDraw, setHasEnteredFreeDraw] = useState(false);
  const [hasDrawHistory, setHasDrawHistory] = useState(false);
  const isFreeDraw = Boolean(roomConfig?.isFreeDraw || gameState?.isFreeDraw || isFreeDrawRoom);

  const handleStartFreeDraw = () => {
    if (!socket) return;
    setHasEnteredFreeDraw(true);
    socket.emit("start_free_draw");
    const myId = persistentPlayerId || socketId;
    if (myId) {
      setActiveDrawers((prev) => (prev.includes(myId) ? prev : [...prev, myId]));
    }
  };

  const handleStopFreeDraw = () => {
    if (!socket) return;
    socket.emit("stop_free_draw");
    const myId = persistentPlayerId || socketId;
    setActiveDrawers((prev) => prev.filter((id) => id !== myId && id !== socketId && id !== persistentPlayerId));
  };

  const openChat = () => {
    if (chatMessagesRef.current.length > 0 && chatMessagesRef.current !== chatMessages) {
      setChatMessages(chatMessagesRef.current);
    }
    setIsChatOpen(true);
    isChatOpenRef.current = true;
    setUnreadCount(0);
    unreadCountRef.current = 0;
  };

  const closeChat = () => {
    setIsChatOpen(false);
    isChatOpenRef.current = false;
    const textarea = document.getElementById("chat-textarea");
    if (textarea) {
      textarea.blur();
    }
  };
  const [guessInput, setGuessInput] = useState("");
  const [chatInput, setChatInput] = useState("");

  const [guesses, setGuesses] = useState<GameActivityMessage[]>([]);
  const [chatMessages, setChatMessages] = useState<Message[]>([]);
  const [currentPlayers, setCurrentPlayers] = useState<PlayerSlot[]>([]);

  // 🛡️ High-Performance Synchronous Mirrors to buffer background updates during active drawing
  const chatMessagesRef = React.useRef<Message[]>([]);
  const guessesRef = React.useRef<GameActivityMessage[]>([]);
  const currentPlayersRef = React.useRef<PlayerSlot[]>([]);
  const unreadCountRef = React.useRef<number>(0);
  const isChatOpenRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  React.useEffect(() => {
    guessesRef.current = guesses;
  }, [guesses]);

  React.useEffect(() => {
    currentPlayersRef.current = currentPlayers;
  }, [currentPlayers]);

  React.useEffect(() => {
    unreadCountRef.current = unreadCount;
  }, [unreadCount]);

  React.useEffect(() => {
    isChatOpenRef.current = isChatOpen;
  }, [isChatOpen]);

  const [selectedProfilePlayer, setSelectedProfilePlayer] = useState<any>(null);
  const lastActiveProfilePlayerRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (selectedProfilePlayer) {
      lastActiveProfilePlayerRef.current = selectedProfilePlayer;
    }
  }, [selectedProfilePlayer]);
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = safeLocalStorage.getItem("gartic_blocked_users");
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      safeLocalStorage.setItem("gartic_blocked_users", JSON.stringify(blockedUsers));
    }
  }, [blockedUsers]);

  const [votekicks, setVotekicks] = useState<Record<string, string[]>>({});
  const [isBanned, setIsBanned] = useState(false);
  const [isRoomFull, setIsRoomFull] = useState(false);
  const [isNicknameTaken, setIsNicknameTaken] = useState(false);
  const [isAuthStoreFull, setIsAuthStoreFull] = useState(false);
  const [showCooldownWarning, setShowCooldownWarning] = useState(false);
  const lastVoteKickTimeRef = React.useRef<number>(0);

  const handleToggleVoteKick = () => {
    if (!selectedProfilePlayer) return;
    const targetPlayerId = selectedProfilePlayer.persistentId || selectedProfilePlayer.id;
    const isRemove = (votekicks[targetPlayerId] || []).includes(persistentPlayerId);

    if (!isRemove) {
      const lastVoteStr = typeof window !== "undefined" ? safeLocalStorage.getItem("gartic_last_votekick_time") : null;
      const lastVoteTime = lastVoteStr ? parseInt(lastVoteStr, 10) : 0;
      const timeSinceLastVote = Date.now() - lastVoteTime;
      if (timeSinceLastVote < 60000) {
        setShowCooldownWarning(true);
        return;
      }
    }

    socket?.emit("submit_vote_kick", { targetPlayerId }, (res: any) => {
      if (res.success) {
        if (!isRemove) {
          if (typeof window !== "undefined") {
            const now = Date.now();
            safeLocalStorage.setItem("gartic_last_votekick_time", now.toString());
            lastVoteKickTimeRef.current = now;
          }
        }
      } else {
        console.error("Votekick error:", res.error);
      }
    });
  };

  const handleToggleBlock = () => {
    if (!selectedProfilePlayer) return;
    const targetId = selectedProfilePlayer.persistentId || selectedProfilePlayer.id;
    setBlockedUsers((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter(id => id !== targetId);
      } else {
        return [...prev, targetId];
      }
    });
  };

  const filteredChatMessages = React.useMemo(() => {
    return chatMessages.filter(msg => {
      if (!msg.senderId) return true;
      const senderPlayer = currentPlayers.find(p => p.id === msg.senderId);
      const pId = senderPlayer?.persistentId;
      const isBlocked = blockedUsers.includes(msg.senderId) || (pId && blockedUsers.includes(pId));
      return !isBlocked;
    });
  }, [chatMessages, blockedUsers, currentPlayers]);

  // Auto-dismiss the room loading screen once player state and canvas draw-history have finished syncing
  useEffect(() => {
    if (currentPlayers.length > 0 && !isCanvasSyncing) {
      const timer = setTimeout(() => {
        setIsInitialLoadingRoom(false);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [currentPlayers.length, isCanvasSyncing]);

  const amIDrawer = React.useMemo(() => {
    if (isFreeDraw) {
      return Boolean(
        (persistentPlayerId && activeDrawers.includes(persistentPlayerId)) ||
        (socketId && activeDrawers.includes(socketId))
      );
    }
    if (!gameState.currentDrawerId) return false;
    if (gameState.currentDrawerId === persistentPlayerId) return true;

    // fallback: locate the player slots
    const drawerPlayer = currentPlayers.find(
      (p) =>
        p.persistentId === gameState.currentDrawerId ||
        p.id === gameState.currentDrawerId,
    );
    if (drawerPlayer && drawerPlayer.persistentId) {
      return drawerPlayer.persistentId === persistentPlayerId;
    }
    const slotMe = currentPlayers.find(
      (p) => p.persistentId === persistentPlayerId,
    );
    if (
      slotMe &&
      drawerPlayer &&
      slotMe.persistentId === drawerPlayer.persistentId
    ) {
      return true;
    }
    return gameState.currentDrawerId === socketId;
  }, [isFreeDraw, activeDrawers, gameState.currentDrawerId, currentPlayers, persistentPlayerId, socketId]);

  const drawerPersistentId = React.useMemo(() => {
    if (!gameState.currentDrawerId) return "lobby";
    const drawerPlayer = currentPlayers.find(
      (p) =>
        p.persistentId === gameState.currentDrawerId ||
        p.id === gameState.currentDrawerId,
    );
    return drawerPlayer?.persistentId || gameState.currentDrawerId;
  }, [gameState.currentDrawerId, currentPlayers]);

  // Clean-up and auto-dismiss of overlays when phase/turn changes
  const amIDrawerRef = React.useRef<boolean>(amIDrawer);
  useEffect(() => {
    amIDrawerRef.current = amIDrawer;
  }, [amIDrawer]);

  useEffect(() => {
    if (gameState?.status !== "DRAWING") {
      setShowReportConfirm(false);
    }
    if (gameState?.status === "CHOOSING" && amIDrawer) {
      setSelectedProfilePlayer(null);
    }
  }, [gameState?.status, amIDrawer]);


  // 🔊 Sound Hooks
  const eventGate = useRoomEventGate();
  const canPlaySoundRef = React.useRef<boolean>(false);
  const prevPlayersLengthRef = React.useRef<number>(0);
  const prevGameStateStatusRef = React.useRef<string>("");
  const prevHintsUsedRef = React.useRef<number>(0);
  const prevCorrectGuessersRef = React.useRef<string[]>([]);

  // 🎬 Real Event Signal: Independent monotonic counter for real ROUND_END events
  const [roundEndAnimationKey, setRoundEndAnimationKey] = useState<number>(0);
  const lastRoundEndEventRef = useRef<{ status: string; reason: string }>({
    status: "",
    reason: "",
  });

  useEffect(() => {
    // Prevent sounds from playing immediately after joining (to avoid notification spam)
    const timer = setTimeout(() => {
      canPlaySoundRef.current = true;
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // Game Status sounds
    const curr = gameState.status;
    const prev = prevGameStateStatusRef.current;
    
    if (eventGate.isLive() && canPlaySoundRef.current && curr !== prev && curr) {
      if (curr === "CHOOSING") {
        if (amIDrawer) {
          soundManager.play("wordSelectionShow");
        } else {
          soundManager.play("roundStart");
        }
      } else if (curr === "ROUND_END") {
        soundManager.play("roundEnd");
      } else if (curr === "PODIUM") {
        soundManager.play("applause");
      }
    }
    prevGameStateStatusRef.current = curr || "";
  }, [gameState.status, amIDrawer, eventGate]);

  useEffect(() => {
    // Hint sounds
    const currHints = gameState.hintsUsed || 0;
    const prevHints = prevHintsUsedRef.current;
    
    if (eventGate.isLive() && canPlaySoundRef.current && currHints > prevHints && currHints > 0) {
      soundManager.play("hintShow");
    }
    prevHintsUsedRef.current = currHints;
  }, [gameState.hintsUsed, eventGate]);

  const isDrawingMode = isFreeDraw ? amIDrawer : (gameState.status === "DRAWING" && amIDrawer);
  const isDrawingModeRef = React.useRef<boolean>(isDrawingMode);

  React.useEffect(() => {
    isDrawingModeRef.current = isDrawingMode;
  }, [isDrawingMode]);

  // Synchronize chat state and Exit X when entering isolated drawing mode
  React.useEffect(() => {
    if (FULL_DRAWING_ISOLATION_TEST && isDrawingMode && (isChatOpenRef.current || isChatOpen)) {
      closeChat();
      if (
        typeof document !== "undefined" &&
        document.activeElement instanceof HTMLElement &&
        (document.activeElement.tagName === "TEXTAREA" || document.activeElement.tagName === "INPUT")
      ) {
        document.activeElement.blur();
      }
    }
  }, [isDrawingMode]);

  // Safely dismiss Skip/Report confirmation modals on drawing turn/role transitions without side effects
  React.useEffect(() => {
    if (!isDrawingMode || gameState?.status !== "DRAWING") {
      setShowSkipConfirm(false);
    }
    if (isDrawingMode || amIDrawer || gameState?.status !== "DRAWING") {
      setShowReportConfirm(false);
    }
  }, [isDrawingMode, gameState?.status, amIDrawer]);

  // 🛡️ When active drawing mode finishes, flush any buffered background data cleanly to React state
  React.useEffect(() => {
    if (!isDrawingMode) {
      if (chatMessagesRef.current.length > 0 && chatMessagesRef.current !== chatMessages) {
        setChatMessages(chatMessagesRef.current);
      }
      if (unreadCountRef.current > 0 && unreadCountRef.current !== unreadCount) {
        setUnreadCount(unreadCountRef.current);
      }
      if (guessesRef.current.length > 0 && guessesRef.current !== guesses) {
        setGuesses(guessesRef.current);
      }
      if (currentPlayersRef.current.length > 0 && currentPlayersRef.current !== currentPlayers) {
        setCurrentPlayers(currentPlayersRef.current);
      }
    }
  }, [isDrawingMode]);

  // ⏱️ Single Unified SmoothTimer Slot targets & active container
  const [drawerTimerSlotEl, setDrawerTimerSlotEl] = useState<HTMLDivElement | null>(null);
  const [spectatorTimerSlotEl, setSpectatorTimerSlotEl] = useState<HTMLDivElement | null>(null);

  const handleDrawerSlotRef = React.useCallback((el: HTMLDivElement | null) => {
    setDrawerTimerSlotEl((prev) => (prev !== el ? el : prev));
  }, []);

  const handleSpectatorSlotRef = React.useCallback((el: HTMLDivElement | null) => {
    setSpectatorTimerSlotEl((prev) => (prev !== el ? el : prev));
  }, []);

  // 🛡️ Drawing Layer Callback & Prop Stabilization (Drawing Isolation Barrier)
  const handleSkipTurnRequest = useCallback(() => {
    setShowSkipConfirm(true);
  }, []);

  const handleRequestHintAction = useCallback(() => {
    socket?.emit("request_hint");
  }, [socket]);

  const handleStopFreeDrawAction = useCallback(() => {
    handleStopFreeDraw();
  }, [socket, persistentPlayerId, socketId]);

  const handleSyncStateChangeAction = useCallback((syncing: boolean) => {
    setIsCanvasSyncing(syncing);
  }, []);

  const handleHistoryLengthChangeAction = useCallback((hasStrokes: boolean) => {
    setHasDrawHistory(hasStrokes);
  }, []);

  const handleAcknowledgeNewPlayer = useCallback((playerId: string) => {
    eventGate.acknowledgeNewPlayer(playerId);
    if (currentPlayersRef.current) {
      currentPlayersRef.current = currentPlayersRef.current.map((p) =>
        (p.persistentId || p.id) === playerId ? { ...p, isNew: false } : p
      );
    }
    setCurrentPlayers((prev) =>
      prev.map((p) => ((p.persistentId || p.id) === playerId ? { ...p, isNew: false } : p))
    );
  }, [eventGate]);

  const canSkipTurn = !isFreeDraw && isDrawingMode && gameState.status === "DRAWING" && !(gameState.correctGuessers && gameState.correctGuessers.length > 0);
  const canRequestHint = !isFreeDraw && isDrawingMode && gameState.status === "DRAWING" && !(gameState.correctGuessers && gameState.correctGuessers.length > 0);

  const hintsRemaining = useMemo(() => {
    if (isFreeDraw || !isDrawingMode) return 0;
    const word = gameState.currentWord || "";
    const words = word.split(" ").filter((w: string) => w.length > 0);
    let maxHints = 0;
    if (words.length <= 1) {
      const charCount = word.replace(/\s/g, "").length;
      maxHints = charCount < 3 ? 1 : 2;
      if (charCount >= 5) {
        maxHints = 3;
      }
    } else {
      maxHints = 1;
      for (const w of words) {
        if (w.length >= 5) maxHints += 2;
        else if (w.length >= 3) maxHints += 1;
      }
    }
    return Math.max(0, maxHints - (gameState.hintsUsed || 0));
  }, [isFreeDraw, isDrawingMode, gameState.currentWord, gameState.hintsUsed]);

  const activeTimerContainer = !isFreeDraw
    ? (isDrawingMode && drawerTimerSlotEl ? drawerTimerSlotEl : spectatorTimerSlotEl)
    : null;

  const hasAlreadyReported = React.useMemo(() => {
    if (!gameState.reports) return false;
    return (
      gameState.reports.includes(persistentPlayerId) ||
      (socket?.id ? gameState.reports.includes(socket.id) : false)
    );
  }, [gameState.reports, persistentPlayerId, socket?.id]);

  const canReport = gameState.status === "DRAWING" && !amIDrawer && !hasAlreadyReported;

  const handleReport = () => {
    if (!canReport) return;
    setShowReportConfirm(true);
  };

  // --- Prolonged Disconnect Timer (20 seconds) ---
  useEffect(() => {
    const isDisconnectedOrRejoining = hasJoinedRoomOnce && (!isConnected || !isRoomJoined);

    if (!isDisconnectedOrRejoining) {
      setIsProlongedDisconnect(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsProlongedDisconnect(true);
    }, 20000);

    return () => {
      clearTimeout(timer);
    };
  }, [hasJoinedRoomOnce, isConnected, isRoomJoined]);

  // --- Block 1: Handle Room Join & Rejoin based on (Re)connection status ---
  useEffect(() => {
    if (!socket) return;

    const handleJoin = () => {
      const currentAttempt = ++joinAttemptRef.current;
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
      }

      // Schedule 10-second timeout for this specific attempt
      joinTimeoutRef.current = setTimeout(() => {
        if (joinAttemptRef.current !== currentAttempt) return;
        console.warn(`[GameRoom] Join room attempt ${currentAttempt} timed out after 10s.`);
        setIsInitialLoadingRoom(false);
        // Timeout does NOT mean room is full. If initial join failed, show timeout error
        if (!hasJoinedRoomOnceRef.current) {
          setIsJoinTimedOut(true);
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
            safeLocalStorage.setItem("gartic_connection_lost", Date.now().toString());
          }
        }
      }, 10000);

      const reconnectOnly = hasEmittedJoin.current || !justJoined;
      console.log(
        `[GameRoom] Sending join_room (attempt ${currentAttempt}):`,
        room,
        "with playerId:",
        persistentPlayerId,
        "socket:",
        socket.id,
        "reconnectOnly:",
        reconnectOnly,
      );
      socket.emit(
        "join_room",
        {
          roomId: room,
          nickname,
          avatar: avatar || nickname.charAt(0).toUpperCase(),
          playerId: persistentPlayerId,
          reconnectSecret,
          reconnectOnly: reconnectOnly,
        },
        (res: any) => {
          // Stale response from a previous attempt: discard
          if (joinAttemptRef.current !== currentAttempt) return;

          if (joinTimeoutRef.current) {
            clearTimeout(joinTimeoutRef.current);
            joinTimeoutRef.current = null;
          }

          if (res && res.success) {
            console.log(`[GameRoom] Successfully joined/reconnected room on attempt ${currentAttempt}.`);
            hasEmittedJoin.current = true;
            setHasJoinedRoomOnce(true);
            setIsRoomJoined(true);
            setIsInitialLoadingRoom(false);
            setIsJoinTimedOut(false);
          } else if (
            res &&
            (res.error === "session_expired" ||
              res.reason === "session_expired")
          ) {
            console.warn(
              "[GameRoom] Server session expired or evicted. Redirecting to setup/lobby.",
            );
            if (typeof window !== "undefined") {
              safeLocalStorage.removeItem("gartic_player_room");
              const reason = res.reason || "connection_lost";
              safeLocalStorage.setItem("gartic_session_expired_reason", reason);
              if (reason === "afk_idle" || reason === "afk_kicked") {
                safeLocalStorage.setItem("gartic_afk_kicked", Date.now().toString());
              } else {
                safeLocalStorage.setItem("gartic_connection_lost", Date.now().toString());
              }
            }
            onLeave?.();
          } else if (res && res.error === "unauthorized") {
            console.warn("[GameRoom] Reconnect rejected: unauthorized session credential mismatch.");
            if (typeof window !== "undefined") {
              safeLocalStorage.removeItem("gartic_player_room");
              safeLocalStorage.setItem("gartic_session_expired_reason", "unauthorized");
            }
            onLeave?.();
          } else if (res && (res.error === "auth_store_full" || res.reason === "auth_store_full")) {
            console.warn("[GameRoom] Rejoin blocked: Server session store is full.");
            setIsAuthStoreFull(true);
            setIsInitialLoadingRoom(false);
          } else if (res && res.error === "nickname_taken") {
            console.warn("[GameRoom] Rejoin blocked: Nickname is already taken.");
            setIsNicknameTaken(true);
            setIsInitialLoadingRoom(false);
          } else if (res && res.error === "banned") {
            console.warn("[GameRoom] Rejoin blocked: Player is banned from room.");
            setIsBanned(true);
            setIsInitialLoadingRoom(false);
          } else if (res && (res.errorCode === "room_full" || res.error)) {
            console.warn("[GameRoom] Join room failed with error:", res.error || res.errorCode);
            if (
              res.errorCode === "room_full" ||
              (typeof res.error === "string" &&
                (res.error.includes("ممتلئة") || res.error.includes("full") || res.error.includes("كامل")))
            ) {
              setIsRoomFull(true);
            }
            setIsInitialLoadingRoom(false);
          }
        },
      );
    };

    if (socket.connected) {
      handleJoin();
    }

    socket.on("connect", handleJoin);

    return () => {
      socket.off("connect", handleJoin);
      if (joinTimeoutRef.current) {
        clearTimeout(joinTimeoutRef.current);
      }
    };
  }, [socket]);

  // --- Local Visual Count Down for the AFK Warning Popup ---
  useEffect(() => {
    if (isAfkPopupOpen) {
      afkCountdownIntervalRef.current = setInterval(() => {
        setAfkCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(afkCountdownIntervalRef.current);
            console.warn("[AFK Engine] Local countdown finished. Waiting for server to kick.");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (afkCountdownIntervalRef.current) {
        clearInterval(afkCountdownIntervalRef.current);
      }
    }

    return () => {
      if (afkCountdownIntervalRef.current) {
        clearInterval(afkCountdownIntervalRef.current);
      }
    };
  }, [isAfkPopupOpen]);

  // --- Smart Awaken Trigger (Page Visibility API) ---
  useEffect(() => {
    if (!socket) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        console.log("[Visibility API] Tab awakened. Syncing with server...");
        if (!socket.connected) {
          console.log("[Visibility API] Socket disconnected. Reconnecting cleanly...");
          socket.connect();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [socket]);

  // --- Block 2: Register Persistent Socket Listeners ---
  useEffect(() => {
    if (!socket) return;

    const onRoomStateUpdate = (state: {
      roomId: string;
      players: any[];
      votekicks?: any;
      isFreeDraw?: boolean;
      activeDrawers?: string[];
      gameState: any;
      hasDrawHistory?: boolean;
    }) => {
      setIsRoomJoined(true);
      if (typeof state.isFreeDraw !== "undefined") {
        setIsFreeDrawRoom(Boolean(state.isFreeDraw));
      }
      if (state.activeDrawers) {
        setActiveDrawers(state.activeDrawers);
      }
      if (typeof state.hasDrawHistory !== "undefined") {
        setHasDrawHistory(Boolean(state.hasDrawHistory));
      } else if (state.gameState && typeof state.gameState.hasDrawHistory !== "undefined") {
        setHasDrawHistory(Boolean(state.gameState.hasDrawHistory));
      }
      if (state.votekicks) {
        setVotekicks(state.votekicks);
      }
      const isActiveRound =
        state.gameState?.status === "DRAWING" ||
        state.gameState?.status === "CHOOSING";

      const newPlayersMap = new Map<string, boolean>();
      if (!eventGate.isLive()) {
        eventGate.hydrateGate(state.players);
        prevPlayersLengthRef.current = state.players.length;
        prevGameStateStatusRef.current = state.gameState?.status || "";
        prevHintsUsedRef.current = state.gameState?.hintsUsed || 0;
        prevCorrectGuessersRef.current = state.gameState?.correctGuessers || [];

        // Baseline for round end events: do not treat initial state as a new event!
        lastRoundEndEventRef.current = {
          status: state.gameState?.status || "",
          reason: state.gameState?.roundEndReason || "",
        };
      } else {
        // Remove players who were in currentPlayersRef.current but are no longer in state.players
        const currentActiveIds = new Set(
          (state.players || []).map((p: any) => p.persistentId || p.id).filter(Boolean)
        );
        currentPlayersRef.current.forEach((prevP) => {
          const prevStableId = prevP?.persistentId || prevP?.id;
          if (prevP && prevStableId && !prevP.isEmpty && !currentActiveIds.has(prevStableId)) {
            eventGate.removePlayer(prevStableId);
          }
        });

        // 🔊 Player Join / Leave sounds: trigger immediately for all players (including the active drawer)
        if (canPlaySoundRef.current && prevPlayersLengthRef.current > 0) {
          if (state.players.length > prevPlayersLengthRef.current) {
            soundManager.play("playerJoin");
          } else if (state.players.length < prevPlayersLengthRef.current) {
            soundManager.play("playerLeave");
          }
        }
        prevPlayersLengthRef.current = state.players.length;

        // Detect real ROUND_END event transitions after initial hydration
        const incomingStatus = state.gameState?.status || "";
        const incomingReason = state.gameState?.roundEndReason || "";
        const prevRound = lastRoundEndEventRef.current;

        if (incomingStatus === "ROUND_END") {
          const isNewRoundEnd =
            prevRound.status !== "ROUND_END" ||
            (incomingReason && incomingReason !== prevRound.reason);

          if (isNewRoundEnd) {
            setRoundEndAnimationKey((k) => k + 1);
          }
        }
        lastRoundEndEventRef.current = {
          status: incomingStatus,
          reason: incomingReason,
        };

        // Calculate isNew for each player before the state updater
        state.players.forEach((p) => {
          const stableId = p.persistentId || p.id;
          if (stableId) {
            newPlayersMap.set(stableId, eventGate.isNewPlayer(stableId));
          }
        });
      }

      const prevPlayers = currentPlayersRef.current;
      const mapped = state.players.map((p) => {
        const stableId = p.persistentId || p.id;
        return {
          id: p.id,
          name: p.name,
          points: p.score || 0,
          wins: p.wins || 0,
          isCurrent:
            isActiveRound &&
            state.gameState?.currentDrawerId === (p.persistentId || p.id),
          isOffline: p.isOffline || false,
          avatar: p.avatar,
          isEmpty: false,
          persistentId: p.persistentId,
          isNew: (stableId ? newPlayersMap.get(stableId) : false) || false,
        };
      });

      mapped.sort((a, b) => {
        // If points are different, sort by points descending
        if (b.points !== a.points) {
          return b.points - a.points;
        }

        // When points are equal, sort deterministically by server join order (index in state.players)
        const indexA_server = state.players.findIndex((p) => p.id === a.id);
        const indexB_server = state.players.findIndex((p) => p.id === b.id);
        if (indexA_server !== -1 && indexB_server !== -1 && indexA_server !== indexB_server) {
          return indexA_server - indexB_server;
        }

        // Ultimate deterministic fallback: player id
        return a.id.localeCompare(b.id);
      });

      currentPlayersRef.current = mapped;

      // 🛡️ Only update currentPlayers state when NOT drawing or on initial hydration to avoid heavy sidebar re-renders
      if (!isDrawingModeRef.current || prevPlayers.length === 0) {
        setCurrentPlayers(mapped);
      }

      if (state.gameState) {
        setGameState((prev: any) => {
          return state.gameState;
        });
      }
    };

    const onTimerTick = (data: { timeLeft: number; status: string }) => {
      // 1. Keep gameStateRef.current.timeLeft synchronously up to date without re-rendering GameRoom
      if (gameStateRef.current) {
        gameStateRef.current.timeLeft = data.timeLeft;
      }

      // 2. Only trigger GameRoom state update / re-render if the game phase status changed
      // (e.g. WAITING -> CHOOSING -> DRAWING -> ROUND_END -> PODIUM)
      // or if round countdown reached zero (boundary transition)
      const statusChanged = data.status !== gameStateRef.current?.status;
      const reachedZero = data.timeLeft <= 0 && (gameStateRef.current?.timeLeft ?? 0) > 0;

      if (statusChanged || reachedZero) {
        setGameState((prev: any) => ({
          ...prev,
          status: data.status,
          timeLeft: data.timeLeft,
        }));
      }
    };

    const onReceiveMessage = (msg: any) => {
      if (chatMessagesRef.current.some((m) => m.id === msg.id)) {
        return;
      }

      const updated = [
        ...chatMessagesRef.current,
        {
          ...msg,
          isSelf: msg.senderId === socket.id,
        },
      ].slice(-40);

      chatMessagesRef.current = updated;

      // 🛡️ Determine if user is Drawer in active DRAWING mode
      const isDrawerDrawing = isDrawingModeRef.current || (amIDrawerRef.current && gameState.status === "DRAWING");

      if (!isChatOpenRef.current) {
        unreadCountRef.current += 1;
        // For Viewers or when not drawing: update unreadCount state immediately
        // For Drawer during DRAWING: keep unreadCount in ref (no rerender) until chat opens or turn ends
        if (!isDrawerDrawing) {
          setUnreadCount(unreadCountRef.current);
        }
      }

      // Viewer or Chat Open: update React state immediately for instant live chat
      // Drawer + DRAWING + Chat Closed: lightweight background buffering in chatMessagesRef (0 rerenders)
      if (!isDrawerDrawing || isChatOpenRef.current) {
        setChatMessages(updated);
      }
    };

    const onReceiveGuess = (msg: any) => {
      // 1. Synchronously buffer every guess into guessesRef (0% data loss)
      if (!guessesRef.current.some((m) => m.id === msg.id)) {
        const updated = [
          ...guessesRef.current,
          {
            ...msg,
            isSelf: msg.senderId === socket.id,
          },
        ].slice(-40);

        guessesRef.current = updated;

        // 🛡️ Only trigger React state update for the hidden guess list if NOT in active drawing mode
        if (!isDrawingModeRef.current) {
          setGuesses(updated);
        }
      }

      // 2. Instant Drawer Feedback & Sounds (NEVER delayed)
      if (msg.eventCode === "guess_hit" || msg.subType === "hit") {
        if (msg.senderId === socket.id) {
          if (guessInputRef.current) {
            guessInputRef.current.blur();
          }
          setShowCorrectAnimation(true);
          
          // 🔊 Play distinct sound when I get the correct answer
          if (eventGate.isLive() && canPlaySoundRef.current) soundManager.play('correctGuessSelf');
          
          setTimeout(() => setShowCorrectAnimation(false), 1500);
        } else {
          // 🔊 Play sound when someone else gets the correct answer (CRITICAL for active drawer)
          if (eventGate.isLive() && canPlaySoundRef.current) soundManager.play('correctGuessOther');
        }

        // 🛡️ Zero-re-render Hit Notification dispatched imperatively to isolated overlay
        hitOverlayRef.current?.addHit({
          id: msg.id || Date.now().toString(),
          name: msg.params?.name ?? msg.sender,
        });
      }

      if (msg.eventCode === "draw_reported" || msg.subType === "report") {
        hitOverlayRef.current?.addHit({
          id: msg.id || Date.now().toString(),
          name: msg.params?.name ?? msg.sender,
          isReport: true,
        });
      }
    };

    const onSessionExpired = (data: any) => {
      console.warn("[GameRoom] Session expired (AFK/Evicted). Returning to lobby.", data);
      if (typeof window !== "undefined") {
        safeLocalStorage.removeItem("gartic_player_room");
        const reason = (data && data.reason) || "connection_lost";
        safeLocalStorage.setItem("gartic_session_expired_reason", reason);
        if (reason === "afk_idle" || reason === "afk_kicked") {
          safeLocalStorage.setItem("gartic_afk_kicked", Date.now().toString());
        } else {
          safeLocalStorage.setItem("gartic_connection_lost", Date.now().toString());
        }
      }
      onLeave?.();
    };

    const onAfkWarning = (data: any) => {
      console.warn("[AFK] Warning received from server. Seconds remaining:", data?.secondsLeft);
      setIsAfkPopupOpen(true);
      setAfkCountdown(data?.secondsLeft || 90);
    };

    const onBannedFromRoom = () => {
      console.warn("[GameRoom] You are banned/kicked from the room by other users.");
      setIsBanned(true);
      setIsInitialLoadingRoom(false);
    };

    const onDrawBinary = () => {
      setHasDrawHistory(true);
    };
    const onDrawHistorySync = (history: any[]) => {
      setHasDrawHistory(Boolean(history && history.length > 0));
    };

    const onDisconnect = () => {
      setIsRoomJoined(false);
    };

    socket.on("disconnect", onDisconnect);
    socket.on("room_state_update", onRoomStateUpdate);
    socket.on("receive_message", onReceiveMessage);
    socket.on("receive_guess", onReceiveGuess);
    socket.on("timer_tick", onTimerTick);
    socket.on("session_expired", onSessionExpired);
    socket.on("afk_warning", onAfkWarning);
    socket.on("banned_from_room", onBannedFromRoom);
    socket.on("draw_binary", onDrawBinary);
    socket.on("draw_history_sync", onDrawHistorySync);

    return () => {
      socket.off("disconnect", onDisconnect);
      socket.off("room_state_update", onRoomStateUpdate);
      socket.off("receive_message", onReceiveMessage);
      socket.off("receive_guess", onReceiveGuess);
      socket.off("timer_tick", onTimerTick);
      socket.off("session_expired", onSessionExpired);
      socket.off("afk_warning", onAfkWarning);
      socket.off("banned_from_room", onBannedFromRoom);
      socket.off("draw_binary", onDrawBinary);
      socket.off("draw_history_sync", onDrawHistorySync);
    };
  }, [socket]);

  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showRoomInfo, setShowRoomInfo] = useState(false);

  useEffect(() => {
    let currentMax = window.visualViewport?.height || window.innerHeight;
    setMaxViewportHeight(currentMax);

    const handleResize = () => {
      if (!window.visualViewport) return;

      const currentHeight = window.visualViewport.height;

      if (currentHeight > currentMax) {
        currentMax = currentHeight;
        setMaxViewportHeight(currentMax);
      }

      // True if height shrunk significantly
      const isKeyboardShowing = currentHeight < currentMax - 150;
      setIsKeyboardOpen(isKeyboardShowing);

      // Calculate keyboard inset for iOS Safari
      // On Android, the main container (100dvh) usually shrinks with the visual viewport.
      // On iOS Safari, the main container stays full height, but visual viewport shrinks.
      if (mainContainerRef.current) {
         const containerHeight = mainContainerRef.current.getBoundingClientRect().height;
         // If container is larger than visual viewport, it means keyboard is covering the bottom
         // and the container didn't shrink to accommodate it (iOS Safari behavior).
         const inset = Math.max(0, containerHeight - currentHeight);
         document.documentElement.style.setProperty("--keyboard-inset", `${inset}px`);
         
         if (inset > 150) {
           iosKeyboardHeightCache.current = inset + 25;
         }
      }

      if (!isKeyboardShowing) {
        // Android specific fix: When keyboard is dismissed using back button,
        // the input remains focused but the keyboard is gone. We must blur it
        // so the room returns to its normal layout. We target Android specifically
        // to ensure we don't interfere with iOS Safari behavior.
        if (typeof window !== "undefined" && /android/i.test(navigator.userAgent || "")) {
          const activeEl = document.activeElement;
          if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
            (activeEl as HTMLElement).blur();
          }
        }
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", handleResize);
      handleResize();
      // We don't listen to scroll here anymore to avoid conflicting with natural panning
    }

    return () => {
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow;
    const originalBodyPosition = document.body.style.position;
    const originalBodyWidth = document.body.style.width;
    const originalBodyHeight = document.body.style.height;

    const originalHtmlOverflow = document.documentElement.style.overflow;
    const originalHtmlPosition = document.documentElement.style.position;
    const originalHtmlHeight = document.documentElement.style.height;

    // Lock body to prevent outer scrolling entirely in the GameRoom,
    // so iOS Safari never scrolls the page up when the keyboard appears.
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.width = "100vw";
    document.body.style.height = "100%";

    document.documentElement.style.overflow = "hidden";
    document.documentElement.style.position = "fixed";
    document.documentElement.style.height = "100%";

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.body.style.position = originalBodyPosition;
      document.body.style.width = originalBodyWidth;
      document.body.style.height = originalBodyHeight;

      document.documentElement.style.overflow = originalHtmlOverflow;
      document.documentElement.style.position = originalHtmlPosition;
      document.documentElement.style.height = originalHtmlHeight;
    };
  }, []);


  const hasGuessedCorrectly = React.useMemo(() => {
    if (!gameState.correctGuessers || gameState.correctGuessers.length === 0) return false;
    const sId = socketId || socket?.id || "";
    const pId = persistentPlayerId || "";
    return (
      (sId ? gameState.correctGuessers.includes(sId) : false) ||
      (pId ? gameState.correctGuessers.includes(pId) : false)
    );
  }, [gameState.correctGuessers, socketId, socket?.id, persistentPlayerId]);

  const isInputDisabled =
    isFreeDraw ||
    gameState.status === "WAITING" ||
    gameState.status === "ROUND_END" ||
    gameState.status === "PODIUM" ||
    gameState.status === "CHOOSING" ||
    amIDrawer ||
    hasGuessedCorrectly;

  useEffect(() => {
    if (isInputDisabled) {
      if (guessInputRef.current) {
        guessInputRef.current.blur();
      }
      setIsInputFocused(false);
    }
  }, [isInputDisabled]);

  const handleIOSFocusBypass = () => {
    if (typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
      document.documentElement.style.setProperty("--keyboard-inset", `${iosKeyboardHeightCache.current}px`);
      window.scrollTo(0, 0);
      setTimeout(() => window.scrollTo(0, 0), 10);
    }
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !guessInput.trim() ||
      hasGuessedCorrectly ||
      amIDrawer
    )
      return;

    socket?.emit("submit_guess", { guess: guessInput.trim() });
    setGuessInput("");
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socket) return;

    socket.emit("send_message", { text: chatInput.trim() });

    setChatInput("");
    const textarea = document.getElementById(
      "chat-textarea",
    ) as HTMLTextAreaElement;
    if (textarea) {
      textarea.style.height = "40px";
    }
  };

  const handleSkipTurn = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    socket?.emit("skip_turn");
    setShowSkipConfirm(false);
  };

  const handleWordSelect = (word: string) => {
    socket?.emit("select_word", { word });
  };

  const roomCapacity = Math.max(currentPlayers.length, getRoomConfig(room).maxPlayers);
  const slots: PlayerSlot[] = Array.from({ length: roomCapacity }).map((_, index) => {
    if (index < currentPlayers.length) {
      const p = currentPlayers[index];
      return {
        ...p,
        isBlocked: (p.persistentId && blockedUsers.includes(p.persistentId)) || blockedUsers.includes(p.id) || false,
      };
    }
    return {
      id: `empty-${index}`,
      name: "Empty",
      points: null,
      isCurrent: false,
      isEmpty: true,
      avatar: "",
    };
  });

  const morphMode = isInputFocused;

  const getMaxTime = () => {
    switch (gameState.status) {
      case "DRAWING":
      case "CHOOSING":
        return 100;
      case "ROUND_END":
        return 8;
      case "PODIUM":
        return 15;
      default:
        return 15;
    }
  };
  const timerPercentage = Math.max(
    0,
    Math.min(100, (gameState.timeLeft / getMaxTime()) * 100),
  );

  const getCurrentDrawerName = () => {
    const player = currentPlayers.find(
      (p) =>
        p.persistentId === gameState.currentDrawerId ||
        p.id === gameState.currentDrawerId,
    );
    return player ? player.name : "";
  };

  // --- Hardware Back Button Interceptor ---
  const activeStatesRef = React.useRef({
    isChatOpen,
    showReportConfirm,
    showSkipConfirm,
    selectedProfilePlayer,
    showRoomInfo,
    showExitConfirm,
    showCooldownWarning
  });

  useEffect(() => {
    activeStatesRef.current = {
      isChatOpen,
      showReportConfirm,
      showSkipConfirm,
      selectedProfilePlayer,
      showRoomInfo,
      showExitConfirm,
      showCooldownWarning
    };
  }, [
    isChatOpen,
    showReportConfirm,
    showSkipConfirm,
    selectedProfilePlayer,
    showRoomInfo,
    showExitConfirm,
    showCooldownWarning
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Create a very deep buffer (15 states) to completely absorb rapid back button presses.
    // Even if the user taps back 5 times in a row very fast, they will only consume our dummy states,
    // and our code will replenish them as the popstate events fire.
    for (let i = 0; i < 15; i++) {
      window.history.pushState({ gartic_trap: i }, "");
    }

    const handlePopState = (e: PopStateEvent) => {
      // Replenish the state immediately to maintain the deep buffer
      window.history.pushState({ gartic_trap: 'replenish' }, "");

      const current = activeStatesRef.current;

      if (current.isChatOpen) {
        setIsChatOpen(false);
        const textarea = document.getElementById("chat-textarea");
        if (textarea) textarea.blur();
      } else if (current.showReportConfirm) {
        setShowReportConfirm(false);
      } else if (current.showSkipConfirm) {
        setShowSkipConfirm(false);
      } else if (current.selectedProfilePlayer) {
        setSelectedProfilePlayer(null);
      } else if (current.showRoomInfo) {
        setShowRoomInfo(false);
      } else if (current.showCooldownWarning) {
        setShowCooldownWarning(false);
      } else if (current.showExitConfirm) {
        setShowExitConfirm(false);
      } else {
        // If nothing is open, open the exit confirm modal
        setShowExitConfirm(true);
      }
    };

    window.addEventListener("popstate", handlePopState);
    
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // --- Browser Unload Protection (beforeunload) ---
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Modern browsers require setting returnValue or returning a string to show the prompt
      e.returnValue = "Are you sure you want to leave the game?";
      return "Are you sure you want to leave the game?";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  const effectiveHeight = "100dvh";

  return (
    <>
      <div
        ref={mainContainerRef}
        className="fixed top-0 left-0 right-0 grid w-full bg-bg-dark-brand font-sans overflow-hidden overscroll-none touch-none"
        style={{
          height: effectiveHeight,
          gridTemplateColumns: "minmax(0, 32%) minmax(0, 68%)",
          gridTemplateRows: "auto minmax(0, 1fr)",
        }}
      >
        {/* Global Exit Room Button */}
        {!isChatOpen && !isKeyboardOpen && (
          <button
            onClick={() => setShowExitConfirm(true)}
            className="absolute top-1 right-1 z-[120] text-gray-800 hover:text-gray-950 transition-colors bg-transparent outline-none"
            title="الخروج من الغرفة"
          >
            <X size={32} strokeWidth={3} />
          </button>
        )}

        {/* Exit Confirmation Dialog */}
        <ExitConfirmModal
          isOpen={showExitConfirm}
          onClose={() => setShowExitConfirm(false)}
          onConfirmExit={() => {
            setShowExitConfirm(false);
            socket?.emit("leave_room", { roomId: room });
            onLeave?.();
          }}
        />

        {/* Top Area (Drawing / Waiting) */}
        {/* 
            ⚠️ CRITICAL ARCHITECTURE RULE: DO NOT CHANGE THE ASPECT RATIO (1.72) OF THE CANVAS. 
            GameRoom uses aspect-[740/430]. Any internal canvas resizing must preserve 
            this exact aspect ratio to prevent spectator layout squishing or grey gaps. 
        */}
        <div
          className={`relative flex flex-col overflow-hidden bg-bg-dark-brand items-center justify-center
                      ${morphMode ? "col-start-2 col-end-3 row-start-1 row-end-2" : "col-start-1 col-end-3 row-start-1 row-end-2"}
                     `}
        >
          <div 
            className={`w-full max-w-full h-auto max-h-full ${!isDrawingMode ? "aspect-[680/396]" : "aspect-[740/430]"} shrink-0 bg-white flex flex-col items-center justify-center overflow-hidden relative ${morphMode ? "rounded-bl-[6px] sm:rounded-bl-[8px]" : ""}`}
          >
            {/* Hint/Word Overlay for spectator view (normal rooms only) */}
            {!isDrawingMode && !isFreeDraw && (
              <ExperimentalWordOverlay
                status={gameState.status}
                isDrawingMode={isDrawingMode}
                isFreeDraw={isFreeDraw}
                amIDrawer={amIDrawer}
                isFullScreenMode={false}
                currentWord={gameState.currentWord}
                revealedIndices={gameState.revealedIndices}
                hintsUsed={gameState.hintsUsed}
                maskedWordArray={gameState.maskedWordArray}
                isRTL={gameState.isRTL}
              />
            )}

            {/* Unified Adaptive Drawing Canvas Container */}
            <div
              className={
                isDrawingMode
                  ? "fixed inset-0 z-[100] bg-gray-300 flex flex-col items-center justify-center overflow-hidden"
                  : "w-full h-full relative flex flex-col"
              }
            >
              {isDrawingMode && !isFreeDraw && (
                <ExperimentalWordOverlay
                  status={gameState.status}
                  isDrawingMode={isDrawingMode}
                  isFreeDraw={isFreeDraw}
                  amIDrawer={amIDrawer}
                  isFullScreenMode={true}
                  currentWord={gameState.currentWord}
                  revealedIndices={gameState.revealedIndices}
                  hintsUsed={gameState.hintsUsed}
                  maskedWordArray={gameState.maskedWordArray}
                  isRTL={gameState.isRTL}
                />
              )}
              
              {/* Free Draw Top Bar: Quick Chat button */}
              {isDrawingMode && isFreeDraw && (
                <div 
                  className="absolute right-0 flex items-center px-3 sm:px-4 z-[150] pointer-events-none"
                  style={{ top: 'clamp(8px, 2vw, 16px)' }}
                  dir="ltr"
                >
                  {/* Right: Chat button (shifted left with mr-12 sm:mr-16 so it never collides with exit X button) */}
                  <div className="flex items-center pointer-events-auto mr-12 sm:mr-16">
                    <button
                      type="button"
                      onClick={openChat}
                      title="الدردشة"
                      className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-[#E2E8F0]/82 hover:bg-[#E2E8F0]/95 active:scale-95 flex items-center justify-center text-[#0A1A38] font-bold transition-[transform,background-color] duration-100 ease-out border border-white/55 ring-1 ring-[#0A1A38]/20 relative cursor-pointer"
                    >
                      <MessageSquare size={18} />
                      {unreadCount > 0 && (
                        <div className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[9px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded-full shadow-md border-2 border-slate-200">
                          {unreadCount > 9 ? "+9" : unreadCount}
                        </div>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <IsolatedDrawingLayer
                readOnly={!isDrawingMode}
                isDrawingMode={isDrawingMode}
                isFreeDraw={isFreeDraw}
                isExperimental={true}
                amIDrawer={amIDrawer}
                currentDrawerId={gameState.currentDrawerId}
                status={gameState.status}
                canSkipTurn={canSkipTurn}
                canRequestHint={canRequestHint}
                hintsRemaining={hintsRemaining}
                onSkipTurnRequest={handleSkipTurnRequest}
                onRequestHintAction={handleRequestHintAction}
                onExitFreeDrawAction={handleStopFreeDrawAction}
                onSyncStateChangeAction={handleSyncStateChangeAction}
                onHistoryLengthChangeAction={handleHistoryLengthChangeAction}
                drawerTimerSlotRef={handleDrawerSlotRef}
                isRoomJoined={isRoomJoined}
              />

              {/* Hit Notifications Overlay (Isolated, zero-re-render Sibling component with fixed slot pool) */}
              <ExperimentalHitOverlay
                ref={hitOverlayRef}
                isDrawingMode={isDrawingMode}
              />
            </div>

            {/* Correct Guess Animation */}
            {showCorrectAnimation && (
              <div className="absolute inset-0 pointer-events-none z-[60] flex items-center justify-center">
                <motion.div
                  key="correct-guess-overlay"
                  initial={{ scale: 0 }}
                  animate={{
                    scale: [0, 1.3, 1, 1, 1.15, 0],
                  }}
                  transition={{
                    duration: 1.4,
                    times: [0, 0.12, 0.20, 0.82, 0.90, 1],
                    ease: ["easeOut", "easeInOut", "linear", "easeOut", "easeIn"],
                  }}
                  className="w-20 h-20 sm:w-24 sm:h-24 bg-[#00E540] rounded-full border-[3px] border-white flex items-center justify-center shadow-none"
                >
                  <motion.svg
                    viewBox="0 0 50 50"
                    className="w-14 h-14 sm:w-16 sm:h-16 text-white"
                  >
                    <motion.path
                      d="M 12 26 L 21 35 L 39 16"
                      fill="transparent"
                      strokeWidth="6"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{
                        pathLength: [0, 1, 1, 0],
                      }}
                      transition={{
                        duration: 1.4,
                        times: [0, 0.20, 0.90, 1],
                        ease: ["easeOut", "linear", "easeIn"],
                      }}
                    />
                  </motion.svg>
                </motion.div>
              </div>
            )}

            <MiniBoardOverlay 
              gameState={gameState} 
              amIDrawer={amIDrawer} 
              currentPlayers={currentPlayers}
              getCurrentDrawerName={getCurrentDrawerName}
              isFreeDraw={isFreeDraw}
              activeDrawersCount={activeDrawers.length}
              hasEnteredFreeDraw={hasEnteredFreeDraw}
              hasDrawHistory={hasDrawHistory}
              roundEndAnimationKey={roundEndAnimationKey}
            />
          </div>

          {/* Spectator Timer Slot (hidden in Free Draw mode) */}
          {!isFreeDraw && (
            <div
              id="timer-slot-spectator"
              ref={handleSpectatorSlotRef}
              className="w-full shrink-0"
            />
          )}

          {/* ⏱️ Single Unified SmoothTimer Instance: Moves cleanly between spectator & drawer slots */}
          {activeTimerContainer &&
            createPortal(
              <SmoothTimer
                key="single-unified-game-timer"
                status={gameState.status}
                initialTimeLeft={gameState.timeLeft}
                maxTime={getMaxTime()}
                isFullScreen={isDrawingMode}
                socket={socket}
                gameState={gameState}
                phaseRemainingMs={gameState.phaseRemainingMs}
                phaseEndsAt={gameState.phaseEndsAt}
              />,
              activeTimerContainer
            )}
        </div>

        {/* Left: Players Sidebar */}
        <PlayersSidebar
          slots={slots}
          gameState={gameState}
          morphMode={morphMode}
          socketId={socketId}
          onPlayerClick={setSelectedProfilePlayer}
          isFreeDraw={isFreeDraw}
          amIDrawer={amIDrawer}
          onAcknowledgeNewPlayer={handleAcknowledgeNewPlayer}
        />

        {/* Right: Actions & Guess Input - Suppressed during FULL DRAWING ISOLATION TEST for active drawer */}
        {(!FULL_DRAWING_ISOLATION_TEST || !isDrawingMode) && (
          <div
            className={`flex flex-col relative bg-bg-panel-brand pb-2 pr-2 pt-0 pl-1 sm:pb-3 sm:pr-3 sm:pt-0 sm:pl-1.5
                        ${morphMode ? "col-start-2 col-end-3 row-start-2 row-end-3" : "col-start-2 col-end-3 row-start-2 row-end-3"}
                       `}
          >
          <div
            className="flex-1 flex flex-col bg-bg-dark-brand rounded-xl sm:rounded-2xl shadow-inner border-[1.5px] border-[#6686A6]/75 overflow-hidden relative"
            style={{ marginBottom: isInputFocused ? "var(--keyboard-inset, 0px)" : "0px" }}
          >
            {/* Actions Bar */}
            <div
              className={`shrink-0 bg-[#0A1A38] border-b border-primary-brand/20 ${isInputFocused ? "hidden" : "block"}`}
            >
              <div className="overflow-hidden">
                <div className="flex gap-2 sm:gap-4 p-2 sm:p-3 justify-around">
                  {!isFreeDraw && (
                    <button
                      id="report-draw-btn"
                      disabled={!canReport}
                      onClick={handleReport}
                      title={hasAlreadyReported ? "You reported this draw" : "Report drawing"}
                      className={`w-9 h-9 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center transition-all shadow-md border ring-[1.5px] ring-[#6686A6]/75
                        ${canReport
                          ? "bg-[#FFC801] hover:bg-[#EAB308] active:bg-[#EAB308] border-[#FFE082] text-[#0A1A38] active:scale-95 cursor-pointer"
                          : "bg-[#233B5A] border-[#45617F] text-white cursor-not-allowed"
                        }`}
                    >
                      <AlertTriangle size={18} />
                    </button>
                  )}
                  <button 
                    onClick={toggleMute}
                    className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg active:scale-95 flex items-center justify-center text-[#0A1A38] transition-all shadow-md border border-[#FFE082] ring-[1.5px] ring-[#6686A6]/75 bg-[#FFC801] hover:bg-[#EAB308] active:bg-[#EAB308] relative overflow-hidden"
                  >
                    {isMuted ? (
                      <VolumeX size={18} className="text-[#0A1A38] z-10" />
                    ) : (
                      <Volume2 size={18} className="text-[#0A1A38] z-10" />
                    )}
                    {isMuted && (
                      <div className="absolute inset-0 m-auto w-[2px] h-[70%] bg-[#0A1A38]/75 -rotate-45 z-0 animate-in fade-in zoom-in duration-200"></div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRoomInfo(true)}
                    className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-[#FFC801] hover:bg-[#EAB308] active:bg-[#EAB308] active:scale-95 flex items-center justify-center text-[#0A1A38] transition-all shadow-md border border-[#FFE082] ring-[1.5px] ring-[#6686A6]/75 cursor-pointer"
                  >
                    <Info size={18} />
                  </button>
                  <button
                    onClick={openChat}
                    className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-[#FFC801] hover:bg-[#EAB308] active:bg-[#EAB308] active:scale-95 flex items-center justify-center text-[#0A1A38] font-bold transition-all shadow-md border border-[#FFE082] ring-[1.5px] ring-[#6686A6]/75 relative"
                  >
                    <MessageSquare size={18} />
                    {unreadCount > 0 && (
                      <div className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[9px] sm:text-[11px] font-bold px-1 py-0.5 rounded-full shadow-md border-2 border-slate-200">
                        {unreadCount > 9 ? "+9" : unreadCount}
                      </div>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Feedback Area (interactive feed) */}
            <GameActivityFeed
              guesses={guesses}
              socketId={socketId}
              persistentPlayerId={persistentPlayerId}
              amIDrawer={amIDrawer}
              isFreeDraw={isFreeDraw}
            />

            {/* Guess Input Area */}
            <div 
              className="px-2 pb-2 pt-1 sm:px-3 sm:pb-3 shrink-0 mt-auto bg-transparent"
              style={{ paddingBottom: '0.5rem' }}
            >
              {isFreeDraw && !isDrawingMode ? (
                <button
                  type="button"
                  onClick={handleStartFreeDraw}
                  dir={isRTL ? "rtl" : "ltr"}
                  className="w-full h-12 px-4 rounded-[24px] bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-sm sm:text-base flex items-center justify-center gap-1.5 sm:gap-2 transition-[transform,background-color] duration-100 ease-out active:scale-95 cursor-pointer border border-white/40"
                >
                  <Pencil className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] shrink-0" />
                  <span className="truncate">
                    {hasEnteredFreeDraw
                      ? tMiniBoard("freeDraw.returnButton")
                      : activeDrawers.length > 0 || hasDrawHistory
                        ? tMiniBoard("freeDraw.joinButton")
                        : tMiniBoard("freeDraw.startButton")}
                  </span>
                </button>
              ) : (
                <form onSubmit={handleGuessSubmit} className="relative">
                {!isInputFocused && !isFreeDraw && (
                  <div
                    className={`absolute ${isRTL ? "right-4" : "left-4"} top-1/2 -translate-y-1/2 transition-opacity duration-200 pointer-events-none ${isInputDisabled ? "text-white/15" : "text-white/50"}`}
                  >
                    <Pencil size={18} />
                  </div>
                )}
                <input
                  ref={guessInputRef}
                  type="search"
                  inputMode="text"
                  enterKeyHint="send"
                  id="guess-input"
                  maxLength={250}
                  dir="auto"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  name="search"
                  data-1p-ignore="true"
                  data-lpignore="true"
                  data-form-type="other"
                  disabled={isInputDisabled || isFreeDraw}
                  value={isInputDisabled || isFreeDraw ? "" : guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (guessInput.trim() && !isInputDisabled && !isFreeDraw) {
                        handleGuessSubmit(e as any);
                      }
                    }
                  }}
                  onFocus={() => {
                    if (isInputDisabled || isFreeDraw) {
                      guessInputRef.current?.blur();
                      return;
                    }
                    handleIOSFocusBypass();
                    setIsInputFocused(true);
                    setIsKeyboardOpen(true);
                  }}
                  onBlur={() => {
                    setIsInputFocused(false);
                  }}
                  placeholder={
                    isFreeDraw
                      ? ""
                      : gameState.status === "WAITING"
                        ? tEvents("guessInput.waiting")
                        : gameState.status === "ROUND_END"
                          ? gameState.roundEndReason === "skipped"
                            ? tEvents("guessInput.skipped")
                            : gameState.roundEndReason === "turn_lost"
                              ? tEvents("guessInput.inactive")
                              : tEvents("guessInput.interval")
                          : gameState.status === "PODIUM"
                            ? tEvents("guessInput.gameOver")
                            : gameState.status === "CHOOSING"
                              ? tEvents("guessInput.choosing")
                              : amIDrawer
                                ? tEvents("guessInput.drawing")
                                : hasGuessedCorrectly
                                  ? tEvents("guessInput.foundAnswer")
                                  : tEvents("guessInput.placeholder")
                  }
                  className={`w-full h-12 border-2 border-transparent rounded-[24px] ${isInputFocused || isFreeDraw ? "px-4" : isRTL ? "pl-4 pr-11" : "pl-11 pr-4"} py-[13px] overflow-x-auto whitespace-nowrap text-white font-bold text-sm sm:text-base outline-none transition-all duration-200 shadow-sm ios-input-focus ${isInputDisabled || isFreeDraw ? `bg-[#0A162B] text-white/30 cursor-not-allowed ${!isFreeDraw && gameState.status === "WAITING" ? "placeholder:text-white/65" : "placeholder:text-white/20"}` : "bg-[#09152B] focus:bg-[#0A1A35] focus:border-primary-brand/40 placeholder:text-white/45"}`}
                  style={{ WebkitTouchCallout: 'default', WebkitUserSelect: 'text', userSelect: 'text' }}
                />
                </form>
              )}
            </div>
          </div>
        </div>
        )}
      </div>

      {/* Chat Overlay */}
      {(!FULL_DRAWING_ISOLATION_TEST || !isDrawingMode) && (
        <OverlayChatRoom
          isChatOpen={isChatOpen}
          viewportOffsetTop={0}
          closeChat={closeChat}
          chatMessages={filteredChatMessages}
          socketId={socketId}
          chatInput={chatInput}
          setChatInput={setChatInput}
          handleChatSubmit={handleChatSubmit}
          iosKeyboardHeightCache={iosKeyboardHeightCache}
        />
      )}

      {/* Skip Confirm Modal */}
      <SkipConfirmModal
        isOpen={showSkipConfirm}
        onClose={() => setShowSkipConfirm(false)}
        onConfirmSkip={handleSkipTurn}
      />

      {/* AFK Popup Modal */}
      <AfkWarningModal
        isOpen={isAfkPopupOpen}
        afkCountdown={afkCountdown}
        onConfirmStay={handleIHaveReturned}
      />

      {/* Report Confirmation Modal */}
      {(!FULL_DRAWING_ISOLATION_TEST || !isDrawingMode) && (
        <ReportConfirmModal
          isOpen={showReportConfirm}
          onClose={() => setShowReportConfirm(false)}
          onConfirmReport={() => {
            setShowReportConfirm(false);
            socket?.emit("report_draw");
          }}
        />
      )}

      {/* Global Overlays for CHOOSING state */}
      {gameState.status === "CHOOSING" && amIDrawer && (
        <ChoosingWordOverlay
          wordOptions={gameState.wordOptions}
          onSelectWord={handleWordSelect}
        />
      )}

      {/* Dynamic Non-Intrusive Connection Status removed to allow silent background connection */}
      <AnimatePresence>
        {isInitialLoadingRoom && (
          <motion.div
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
            className="fixed inset-0 flex flex-col items-center justify-center bg-[#061220] z-[5000] cursor-not-allowed select-none touch-none"
            style={{ pointerEvents: isInitialLoadingRoom ? "auto" : "none" }}
          >
            <div className="flex flex-col items-center">
              <div className="relative w-14 h-14">
                <div className="absolute inset-0 rounded-full border-4 border-[#1AD2FF]/20" />
                <div className="absolute inset-0 rounded-full border-4 border-t-[#1AD2FF] animate-spin" />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 🌐 Independent Connection Status Overlay (CONNECTION-STATUS-UX-1) */}
      <RoomConnectionStatusOverlay
        isVisible={hasJoinedRoomOnce && (!isConnected || !isRoomJoined)}
        isConnected={isConnected}
        isProlongedDisconnect={isProlongedDisconnect}
        onReturnToLobby={() => {
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
      />

      {/* Profile Modal */}
      <PlayerProfileModal
        isOpen={!!selectedProfilePlayer}
        playerToRender={selectedProfilePlayer || lastActiveProfilePlayerRef.current}
        isSelf={
          (() => {
            const p = selectedProfilePlayer || lastActiveProfilePlayerRef.current;
            return p ? (p.persistentId === persistentPlayerId || p.id === socket?.id) : false;
          })()
        }
        alreadyVoted={
          (() => {
            const p = selectedProfilePlayer || lastActiveProfilePlayerRef.current;
            if (!p) return false;
            const targetId = p.persistentId || p.id;
            return (votekicks[targetId] || []).includes(persistentPlayerId);
          })()
        }
        isBlocked={
          (() => {
            const p = selectedProfilePlayer || lastActiveProfilePlayerRef.current;
            if (!p) return false;
            const targetId = p.persistentId || p.id;
            return blockedUsers.includes(targetId);
          })()
        }
        onClose={() => setSelectedProfilePlayer(null)}
        onToggleBlock={handleToggleBlock}
        onToggleVoteKick={handleToggleVoteKick}
      />

      {/* Room Details Modal (View Mode) */}
      {(!FULL_DRAWING_ISOLATION_TEST || !isDrawingMode) && (
        <RoomInfoModal
          isOpen={showRoomInfo}
          selectedRoom={room}
          mode="view"
          playerCount={currentPlayersRef.current.length > 0 ? currentPlayersRef.current.length : currentPlayers.length}
          onClose={() => setShowRoomInfo(false)}
        />
      )}

      {/* Room Alert Modals */}
      <RoomAlertModals
        showCooldownWarning={showCooldownWarning}
        onCloseCooldownWarning={() => setShowCooldownWarning(false)}
        shouldRenderCooldown={!FULL_DRAWING_ISOLATION_TEST || !isDrawingMode}
        isBanned={isBanned}
        onLeaveFromBanned={() => {
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
        isNicknameTaken={isNicknameTaken}
        onLeaveFromNicknameTaken={() => {
          setIsNicknameTaken(false);
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
        isRoomFull={isRoomFull}
        onLeaveFromRoomFull={() => {
          setIsRoomFull(false);
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
        isAuthStoreFull={isAuthStoreFull}
        onLeaveFromAuthStoreFull={() => {
          setIsAuthStoreFull(false);
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
        isJoinTimedOut={isJoinTimedOut}
        onLeaveFromJoinTimeout={() => {
          setIsJoinTimedOut(false);
          if (typeof window !== "undefined") {
            safeLocalStorage.removeItem("gartic_player_room");
          }
          onLeave?.();
        }}
      />
    </>
  );
}
