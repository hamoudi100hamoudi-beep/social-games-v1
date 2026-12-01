/* 
 * 🧪 EXPERIMENTAL DRAWING BOARD (Task 3: Critical Path Isolation)
 * Handles UI layers, toolbar, menus, and palette bindings with zero mount shock.
 * Pre-mounts all drawing controls and defers non-critical DOM/layout work.
 * All core drawing operations are delegated to DrawingCanvasCore.
 */
import React, { useEffect, useRef, useState, useTransition } from 'react';
import { 
  Pencil, Eraser, Undo2, Redo2, FileX, RefreshCcw, 
  Lightbulb, FastForward, Circle, Square, PaintBucket, Minus, Pipette, Maximize2, ZoomIn,
  ArrowLeft, Eye, EyeOff
} from 'lucide-react';
import { ToolType } from '../../types/draw';
import {
  TOP_COLORS,
  BOT_COLORS
} from '../../utils/drawBinaryHelper';
import DrawingCanvasCore, { DrawingCanvasCoreRef } from '../game/DrawingCanvasCore';
import FlipaClipControls from '../game/FlipaClipControls';
import ColorWheelModal from '../game/ColorWheelModal';
import CinematicModal from '../game/CinematicModal';
import { safeLocalStorage } from '../../utils/storage';
import { useAppTranslation } from '../../i18n/useAppTranslation';
import { soundManager } from '../../utils/soundManager';

/**
 * 🧪 DIAGNOSTIC TEST FLAG (Color Wheel):
 * Tests if the presence / mounting / execution of ColorWheelModal in Experimental Draw
 * impacts rendering or tool performance, replicating Free Draw behavior under experiment.
 * When true: ColorWheelModal is enabled and can be opened in Experimental Draw when isExperimental is true.
 * When false: ColorWheelModal is completely disabled in Experimental Draw.
 * Default: true for diagnostic test.
 */
export const EXPERIMENTAL_COLOR_WHEEL_TEST = true;

/**
 * 🧪 DIAGNOSTIC TEST FLAG (Batch 1 - Input Path Optimizations):
 * Enables the 3 input optimizations from Free Draw in Experimental Draw:
 * 1. Native getCoalescedEvents() sub-frame precision
 * 2. Removal of synthetic manual Lerp interpolation
 * 3. Edge raw trajectory + unconstrained pointer capture
 *
 * When true: Experimental Draw activates these 3 input optimizations.
 * When false: Experimental Draw reverts to legacy clamped & lerped input handling.
 * Default: true for Batch 1 test.
 */
export const EXPERIMENTAL_INPUT_OPTIMIZATIONS_TEST = true;

/**
 * 🧪 DIAGNOSTIC TEST FLAG (Batch 2 - Bitmap Undo/Redo Cache):
 * Enables 1-step Bitmap Canvas snapshot cache in Experimental Draw:
 * - Instant single-step Undo/Redo via direct pixel blit instead of full history replay
 * - Invalidates cleanly on multiplayer/remote packets
 *
 * When true: Experimental Draw activates the 1-step Bitmap Undo/Redo cache.
 * When false: Experimental Draw reverts to full command history replay.
 * Default: true for Batch 2 test.
 */
export const EXPERIMENTAL_BITMAP_UNDO_TEST = true;


/**
 * 🧪 DIAGNOSTIC TEST FLAG (Batch 4 - Option B: Canvas Alpha + Transparent Background):
 * Tests if switching the Primary Drawing Canvas 2D context to alpha: true and CSS background to bg-transparent
 * (matching Free Draw's compositing model while container provides the solid white background)
 * induces low-zoom interaction lag.
 * Note: Eraser logic is completely untouched and continues writing solid white (#ffffff).
 *
 * When true: Experimental Draw sets primary canvas to alpha: true and CSS to bg-transparent.
 * When false: Experimental Draw sets primary canvas to alpha: false with CSS bg-white.
 * Default: true for Option B diagnostic test.
 */
export const EXPERIMENTAL_CANVAS_ALPHA_TEST = true;

/**
 * 🧪 DIAGNOSTIC TEST FLAG (Batch 5 - Destination-Out Eraser):
 * Tests if using native destination-out compositing for the Eraser tool
 * (clearing canvas pixels to transparent instead of drawing solid white #ffffff)
 * in Experimental Draw triggers low-zoom lag or performance degradation.
 *
 * When true: Experimental Draw uses globalCompositeOperation = 'destination-out' for eraser.
 * When false: Experimental Draw paints solid #ffffff for eraser.
 * Default: true for final diagnostic test.
 */
export const EXPERIMENTAL_DESTINATION_OUT_ERASER_TEST = true;

const LOGICAL_HEIGHT = 430;

export interface ExperimentalDrawingBoardProps {
  readOnly?: boolean;
  onSkipTurn?: () => void;
  onRequestHint?: () => void;
  hintsRemaining?: number;
  timerPercentage?: number;
  timerBarNode?: React.ReactNode;
  currentDrawerId?: string;
  status?: string;
  key?: any;
  onSyncStateChange?: (syncing: boolean) => void;
  isFreeDraw?: boolean;
  isExperimental?: boolean;
  onHistoryLengthChange?: (hasStrokes: boolean) => void;
  amIDrawer?: boolean;
  onExitFreeDraw?: () => void;
  isRoomJoined?: boolean;
}

export const ExperimentalDrawingBoard: React.FC<ExperimentalDrawingBoardProps> = ({
  readOnly = false,
  onSkipTurn,
  onRequestHint,
  hintsRemaining = 0,
  timerBarNode,
  currentDrawerId,
  status,
  onSyncStateChange,
  isFreeDraw = false,
  isExperimental = false,
  onHistoryLengthChange,
  amIDrawer = false,
  onExitFreeDraw,
  isRoomJoined,
}) => {
  const canvasCoreRef = useRef<DrawingCanvasCoreRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { t, isRTL } = useAppTranslation('modals');
  const { t: tCommon } = useAppTranslation('common');

  // 🧪 Diagnostic flag logic: Color Wheel is active in Free Draw, or in Experimental mode when flag is true
  const isColorWheelEnabled = isFreeDraw || Boolean(isExperimental && EXPERIMENTAL_COLOR_WHEEL_TEST);

  // Layout scale tracking for thickness preview bubble resizing - scheduled via rAF to eliminate layout thrash
  const [baseScale, setBaseScale] = useState(1);

  // Tool States
  const [activeMenu, setActiveMenu] = useState<'tools' | 'controls' | null>(null);
  const [tool, setTool] = useState<ToolType>('pencil');
  const [color, setColor] = useState('#000000');
  const [penWidth, setPenWidth] = useState(2);
  const [penOpacity, setPenOpacity] = useState(1);
  const [eraserWidth, setEraserWidth] = useState(30);
  const [eraserOpacity, setEraserOpacity] = useState(0.9);
  const [bucketOpacity, setBucketOpacity] = useState(1);
  const [historyState, setHistoryState] = useState({ index: 0, length: 0 });
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Floating Names Preference (Free Draw only - default true)
  const [showFloatingNames, setShowFloatingNames] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = safeLocalStorage.getItem('gartic_show_floating_names');
      if (stored !== null) return stored === 'true';
    }
    return true;
  });
  const [showFloatingNamesConfirm, setShowFloatingNamesConfirm] = useState(false);

  // Turn tracking guards
  const prevReadOnlyRef = useRef(true);
  const prevStatusRef = useRef<string | undefined>(undefined);
  const hasResetForCurrentTurnRef = useRef(false);

  useEffect(() => {
    const leftDrawingMode = prevReadOnlyRef.current === false && readOnly === true;
    if (leftDrawingMode) {
      setActiveMenu(null);
      setShowClearConfirm(false);
      setShowFloatingNamesConfirm(false);
      setTool((currentTool) =>
        currentTool === 'pipette' ? (previousTool.current || 'pencil') : currentTool
      );
    }

    if (isFreeDraw) {
      prevReadOnlyRef.current = readOnly;
      prevStatusRef.current = status;
      return;
    }

    const resetToolsToDefault = () => {
      setTool('pencil');
      setColor('#000000');
      setPenWidth(2);
      setPenOpacity(1);
      setEraserWidth(30);
      setEraserOpacity(0.9);
      setBucketOpacity(1);
      setActiveMenu(null);
      previousTool.current = 'pencil';
      hasResetForCurrentTurnRef.current = true;
    };

    // 1. Pre-initialization during CHOOSING if local player is drawer
    if (status === 'CHOOSING' && amIDrawer && !hasResetForCurrentTurnRef.current) {
      resetToolsToDefault();
    }

    // 2. Safety fallback for direct transition to DRAWING
    const becameDrawer = prevReadOnlyRef.current === true && readOnly === false;
    const drawingStartedAsArtist = status === 'DRAWING' && prevStatusRef.current !== 'DRAWING' && !readOnly;
    if ((becameDrawer || drawingStartedAsArtist) && !hasResetForCurrentTurnRef.current) {
      resetToolsToDefault();
    }

    // 3. Reset guard flag when round finishes
    if (status === 'ROUND_END' || status === 'PODIUM' || status === 'WAITING') {
      hasResetForCurrentTurnRef.current = false;
    }

    prevReadOnlyRef.current = readOnly;
    prevStatusRef.current = status;
  }, [readOnly, status, isFreeDraw, amIDrawer]);

  // Persistent Zoom & Pan preference
  const [zoomEnabled, setZoomEnabled] = useState(() => {
    if (isFreeDraw) return true;
    if (typeof window !== 'undefined') {
      return safeLocalStorage.getItem('gartic_zoom_enabled') === 'true';
    }
    return false;
  });

  useEffect(() => {
    if (isFreeDraw) {
      setZoomEnabled(true);
    }
  }, [isFreeDraw]);

  const toggleZoom = () => {
    const nextVal = !zoomEnabled;
    setZoomEnabled(nextVal);
    if (typeof window !== 'undefined') {
      safeLocalStorage.setItem('gartic_zoom_enabled', nextVal ? 'true' : 'false');
    }
  };

  const handleResetZoom = () => {
    canvasCoreRef.current?.resetZoom?.();
  };

  // References
  const previousTool = useRef<ToolType>('pencil');
  const colorsScrollRef = useRef<HTMLDivElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  // Desktop drag scroller for color selector
  useEffect(() => {
    const el = colorsScrollRef.current;
    if (!el) return;
    let isDown = false;
    let startX: number;
    let scrollLeft: number;

    const handleMouseDown = (e: MouseEvent) => {
      isDown = true;
      startX = e.pageX - el.offsetLeft;
      scrollLeft = el.scrollLeft;
    };
    const handleMouseLeave = () => {
      isDown = false;
    };
    const handleMouseUp = () => {
      isDown = false;
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      const walk = (x - startX) * 1.5;
      el.scrollLeft = scrollLeft - walk;
    };

    el.addEventListener('mousedown', handleMouseDown, { passive: false });
    el.addEventListener('mouseleave', handleMouseLeave);
    el.addEventListener('mouseup', handleMouseUp);
    el.addEventListener('mousemove', handleMouseMove, { passive: false });
    return () => {
      el.removeEventListener('mousedown', handleMouseDown);
      el.removeEventListener('mouseleave', handleMouseLeave);
      el.removeEventListener('mouseup', handleMouseUp);
      el.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  // 🛡️ Task 3: Non-blocking baseScale calculation scheduled via requestAnimationFrame
  // Eliminates synchronous reflow locks and avoids re-render loops
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let rafId: number | null = null;

    const obs = new ResizeObserver((entries) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        for (const entry of entries) {
          const { height } = entry.contentRect;
          if (height === 0) continue;
          const targetScale = height / LOGICAL_HEIGHT;
          setBaseScale((prev) => (Math.abs(prev - targetScale) > 0.01 ? targetScale : prev));
        }
      });
    });

    obs.observe(container);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, []);

  const changeTool = (newTool: ToolType) => {
    if (newTool !== 'pipette') {
      previousTool.current = newTool;
    }
    setTool(newTool);
    setActiveMenu(null);
  };

  const currentWidth = tool === 'eraser' ? eraserWidth : penWidth;
  const currentOpacity = tool === 'eraser' ? eraserOpacity : (tool === 'bucket' ? bucketOpacity : penOpacity);

  const undo = () => {
    canvasCoreRef.current?.undo();
  };

  const redo = () => {
    canvasCoreRef.current?.redo();
  };

  const confirmClear = () => {
    canvasCoreRef.current?.clear();
    setShowClearConfirm(false);
  };

  const requestClearCanvas = () => {
    setShowClearConfirm(true);
  };

  const handleToggleFloatingNames = () => {
    setShowFloatingNamesConfirm(true);
  };

  const confirmToggleFloatingNames = () => {
    const nextVal = !showFloatingNames;
    setShowFloatingNames(nextVal);
    if (typeof window !== 'undefined') {
      safeLocalStorage.setItem('gartic_show_floating_names', nextVal ? 'true' : 'false');
    }
    setShowFloatingNamesConfirm(false);
  };

  const handleRootPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeMenu !== 'tools' || showClearConfirm || showFloatingNamesConfirm) return;
    const target = e.target as Element | null;
    if (!target) return;
    if (toolsMenuRef.current?.contains(target)) return;
    if (target.closest('[data-tools-toggle="true"], [data-keep-tools-open="true"]')) return;
    setActiveMenu(null);
  };

  return (
    <div
      onPointerDownCapture={handleRootPointerDownCapture}
      className="flex flex-col h-full w-full overflow-hidden bg-white touch-none select-none"
      dir="rtl"
    >
      
      {/* Clean Drawing Confirm Modal */}
      <CinematicModal
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        titleType="report"
        titleText={t('titles.clean')}
        arabicDisplay={isRTL}
        buttons={[
          {
            id: "clean-confirm-no-btn",
            text: <span className="text-white font-black">{tCommon('actions.no')}</span>,
            onClick: () => setShowClearConfirm(false),
            variant: "primary",
          },
          {
            id: "clean-confirm-yes-btn",
            text: <span className="text-white font-black">{tCommon('actions.yes')}</span>,
            onClick: confirmClear,
            variant: "danger",
          },
        ]}
      >
        <div className="w-20 h-20 sm:w-26 sm:h-26 flex items-center justify-center mx-auto mb-3 sm:mb-4 mt-1 relative shrink-0">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#EF4444]/12 border-2 border-[#EF4444]/30 flex items-center justify-center shadow-inner">
            <RefreshCcw className="w-8 h-8 sm:w-10 sm:h-10 text-[#EF4444] drop-shadow-sm animate-clean-spin" strokeWidth={2.8} />
          </div>
        </div>

        <h3
          id="clean-confirm-desc"
          dir={isRTL ? 'rtl' : 'ltr'}
          className="text-[18px] sm:text-[22px] font-black text-[#2E2882] leading-snug tracking-tight mb-3 sm:mb-4 text-center"
        >
          {t('clean.question')}
        </h3>
      </CinematicModal>

      {/* Floating Drawing Names Confirm Modal (Free Draw Only) */}
      {isFreeDraw && (
        <CinematicModal
          isOpen={showFloatingNamesConfirm}
          onClose={() => setShowFloatingNamesConfirm(false)}
          titleType="report"
          titleText={t('titles.names')}
          arabicDisplay={isRTL}
          buttons={[
            {
              id: "names-confirm-no-btn",
              text: <span className="text-white font-black">{tCommon('actions.no')}</span>,
              onClick: () => setShowFloatingNamesConfirm(false),
              variant: "primary",
            },
            {
              id: "names-confirm-yes-btn",
              text: <span className="text-white font-black">{tCommon('actions.yes')}</span>,
              onClick: confirmToggleFloatingNames,
              variant: showFloatingNames ? "danger" : "primary",
            },
          ]}
        >
          <div className="w-20 h-20 sm:w-26 sm:h-26 flex items-center justify-center mx-auto mb-3 sm:mb-4 mt-1 relative shrink-0">
            <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center shadow-inner border-2 ${
              showFloatingNames 
                ? 'bg-[#EF4444]/12 border-[#EF4444]/30 text-[#EF4444]' 
                : 'bg-[#3B82F6]/12 border-[#3B82F6]/30 text-[#3B82F6]'
            }`}>
              {showFloatingNames ? (
                <EyeOff className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-sm" strokeWidth={2.5} />
              ) : (
                <Eye className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-sm" strokeWidth={2.5} />
              )}
            </div>
          </div>

          <h3
            id="names-confirm-desc"
            dir={isRTL ? 'rtl' : 'ltr'}
            className="text-[18px] sm:text-[22px] font-black text-[#2E2882] leading-snug tracking-tight mb-3 sm:mb-4 text-center"
          >
            {showFloatingNames ? t('names.hideQuestion') : t('names.showQuestion')}
          </h3>
        </CinematicModal>
      )}

      {/* Canvas Container Area */}
      <div ref={containerRef} dir="ltr" className="flex-1 relative bg-gray-300 overflow-hidden w-full h-full cursor-crosshair">
        
        {/* Core isolated draw canvas layer (Architectural Boundary - drawing algorithms protected) */}
        <DrawingCanvasCore
          ref={canvasCoreRef}
          readOnly={readOnly}
          tool={tool}
          color={color}
          thickness={currentWidth}
          opacity={currentOpacity}
          currentDrawerId={currentDrawerId}
          status={status}
          isZoomEnabled={zoomEnabled}
          isFreeDraw={isFreeDraw}
          isExperimental={isExperimental}
          isRoomJoined={isRoomJoined}
          showFloatingNames={isFreeDraw ? showFloatingNames : false}
          enableInputOptimizations={Boolean(isExperimental && EXPERIMENTAL_INPUT_OPTIMIZATIONS_TEST)}
          enableBitmapUndoCache={Boolean(isExperimental && EXPERIMENTAL_BITMAP_UNDO_TEST)}
          enableCanvasAlpha={Boolean(isExperimental && EXPERIMENTAL_CANVAS_ALPHA_TEST)}
          enableDestinationOutEraser={Boolean(isExperimental && EXPERIMENTAL_DESTINATION_OUT_ERASER_TEST)}
          onHistoryStateChange={(idx, len) => {
            setHistoryState({ index: idx, length: len });
            onHistoryLengthChange?.(idx > 0);
          }}
          onPipetteColorPicked={(hex) => {
            setColor(hex);
            if (tool === 'pipette') {
              changeTool(previousTool.current);
            }
          }}
          onSyncStateChange={onSyncStateChange}
          deferredReset={true}
        />

        {/* 🛡️ Task 3: Pre-mounted FlipaClip Brush Controls - Always in DOM to prevent Mount Shock */}
        <div
          className={`absolute bottom-2.5 right-2.5 z-20 ${
            readOnly ? 'hidden pointer-events-none' : 'block pointer-events-auto'
          }`}
          aria-hidden={readOnly}
        >
          <FlipaClipControls
            readOnly={readOnly}
            tool={tool}
            color={color}
            currentWidth={currentWidth}
            currentOpacity={currentOpacity}
            baseScale={baseScale}
            isFreeDraw={isColorWheelEnabled}
            onColorChange={(newColor) => {
              setColor(newColor);
              if (tool === 'eraser') {
                changeTool(previousTool.current || 'pencil');
              }
            }}
            onWidthChange={(w) => {
              if (tool === 'eraser') setEraserWidth(w);
              else setPenWidth(w);
            }}
            onOpacityChange={(op) => {
              if (tool === 'eraser') setEraserOpacity(op);
              else if (tool === 'bucket') setBucketOpacity(op);
              else setPenOpacity(op);
            }}
          />
        </div>

        {/* Overlay Tools Sub-Menu (Rendered conditionally when activeMenu is 'tools') */}
        {!readOnly && activeMenu === 'tools' && (
          <div
            ref={toolsMenuRef}
            className="absolute bottom-[56px] left-[6px] grid grid-cols-2 gap-2 bg-[#0A1A38]/90 p-2.5 rounded-2xl border border-white/15 z-20 pointer-events-auto animate-in fade-in slide-in-from-bottom-2"
          >
            <SubToolBtn icon={<Pencil />} active={tool==='pencil'} onClick={() => changeTool('pencil')} />
            <SubToolBtn icon={<Eraser />} active={tool==='eraser'} onClick={() => changeTool('eraser')} />
            <SubToolBtn icon={<Square fill="currentColor" />} active={tool==='fillRect'} onClick={() => changeTool('fillRect')} />
            <SubToolBtn icon={<Square />} active={tool==='strokeRect'} onClick={() => changeTool('strokeRect')} />
            <SubToolBtn icon={<Circle fill="currentColor" />} active={tool==='fillCircle'} onClick={() => changeTool('fillCircle')} />
            <SubToolBtn icon={<Circle />} active={tool==='strokeCircle'} onClick={() => changeTool('strokeCircle')} />
            <SubToolBtn icon={<PaintBucket />} active={tool==='bucket'} onClick={() => changeTool('bucket')} />
            <SubToolBtn icon={<Minus />} active={tool==='line'} onClick={() => changeTool('line')} />
            <SubToolBtn icon={<Pipette />} active={tool==='pipette'} onClick={() => changeTool('pipette')} />
            <SubToolBtn icon={<FileX />} onClick={requestClearCanvas} keepToolsOpen title="مسح اللوحة" />
            
            {isFreeDraw && (
              <SubToolBtn 
                icon={showFloatingNames ? <EyeOff /> : <Eye />} 
                onClick={handleToggleFloatingNames}
                active={showFloatingNames}
                keepToolsOpen
                title={showFloatingNames ? "إخفاء أسماء اللاعبين أثناء الرسم" : "إظهار أسماء اللاعبين أثناء الرسم"}
                ariaLabel={showFloatingNames ? "إخفاء أسماء اللاعبين" : "إظهار أسماء اللاعبين"}
              />
            )}
            
            <div className="col-span-2 h-[1px] bg-white/10 my-1 rounded-full"></div>
            
            <SubToolBtn 
              icon={<Undo2 />} 
              onClick={undo} 
              disabled={historyState.index <= 0}
              keepToolsOpen
            />
            <SubToolBtn 
              icon={<Redo2 />} 
              onClick={redo} 
              disabled={historyState.index >= historyState.length - 1}
              keepToolsOpen
            />
          </div>
        )}

        {/* 🛡️ Task 3: Pre-mounted Floating Action Buttons */}
        <div
          className={`absolute top-3 left-3 flex flex-col gap-1.5 z-30 transition-opacity duration-150 ${
            readOnly ? 'opacity-0 pointer-events-none invisible' : 'opacity-100 pointer-events-auto'
          }`}
          dir="ltr"
          aria-hidden={readOnly}
        >
          <div className="flex gap-1.5">
            {isFreeDraw ? (
              onExitFreeDraw && (
                <button
                  type="button"
                  onClick={onExitFreeDraw}
                  title="العودة للروم"
                  className="w-[32px] h-[32px] bg-[#E2E8F0]/82 hover:bg-[#E2E8F0]/95 text-[#0A1A38] rounded-lg flex items-center justify-center border border-white/55 ring-1 ring-[#0A1A38]/20 transition-[transform,background-color] duration-100 ease-out active:scale-95 cursor-pointer select-none"
                >
                  <ArrowLeft size={16} strokeWidth={2.5} />
                </button>
              )
            ) : (
              <button 
                type="button"
                onClick={toggleZoom} 
                title={zoomEnabled ? "تعطيل وضع التكبير والتنقل" : "تفعيل وضع التكبير والتنقل (بإصبعين)"}
                className={`w-[32px] h-[32px] rounded-lg flex items-center justify-center border ring-1 ring-[#0A1A38]/20 transition-[transform,background-color,border-color] duration-100 ease-out select-none active:scale-95 cursor-pointer
                  ${zoomEnabled 
                    ? 'bg-[#FFC801]/88 hover:bg-[#FFC801] text-[#0A1A38] border-[#FFD334]' 
                    : 'bg-[#E2E8F0]/82 hover:bg-[#E2E8F0]/95 text-[#0A1A38] border-white/55'}`}
              >
                <ZoomIn size={16} strokeWidth={2.5} />
              </button>
            )}

            {zoomEnabled && (
              <button 
                type="button"
                onClick={handleResetZoom} 
                title="توسيط وإعادة تعيين اللوحة"
                className="w-[32px] h-[32px] bg-[#E2E8F0]/82 hover:bg-[#E2E8F0]/95 text-[#0A1A38] rounded-lg flex items-center justify-center border border-white/55 ring-1 ring-[#0A1A38]/20 transition-[transform,background-color] duration-100 ease-out active:scale-95 text-xs font-bold cursor-pointer select-none"
              >
                <Maximize2 size={13} strokeWidth={3} />
              </button>
            )}
          </div>
        </div>

      </div>
      
      {/* 🛡️ Task 3: Pre-mounted Bottom Toolbar with integrated timer and controls */}
      {/* Kept mounted in the DOM to eliminate Mount Shock; toggles via CSS display */}
      <div
        className={`bg-game-primary-blue flex flex-col shrink-0 pb-safe z-30 transition-[opacity] duration-150 ${
          readOnly ? 'hidden pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
        dir="ltr"
        aria-hidden={readOnly}
      >
        {timerBarNode && (
          <div className="w-full">
            {timerBarNode}
          </div>
        )}

        <div className="p-2 sm:p-2.5 pt-1.5 flex items-center justify-between gap-0">
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 1. Swap eraser/pencil toggle button */}
            <ActionBtn 
              icon={<SwapIcon />} 
              onClick={() => {
                if (tool === 'eraser') changeTool('pencil');
                else if (tool === 'pencil') changeTool('eraser');
                else changeTool('pencil');
              }} 
              className="!rounded-lg"
            />

            {/* 2. Tool selector */}
            <ActionBtn 
              icon={
                tool === 'eraser' ? <Eraser /> :
                tool === 'bucket' ? <PaintBucket /> :
                tool === 'fillRect' ? <Square fill="currentColor" /> :
                tool === 'strokeRect' ? <Square /> :
                tool === 'fillCircle' ? <Circle fill="currentColor" /> :
                tool === 'strokeCircle' ? <Circle /> :
                tool === 'line' ? <Minus /> :
                tool === 'pipette' ? <Pipette /> :
                <Pencil />
              } 
              onClick={() => setActiveMenu(m => m === 'tools' ? null : 'tools')} 
              dataToolsToggle
              className="!rounded-lg"
            />

            {/* 3. Hint bulb with Red Badge - Pre-mounted to eliminate layout shifts and DOM churn */}
            <div className={`relative shrink-0 ${hintsRemaining > 0 && onRequestHint ? 'block' : 'hidden'}`}>
              <ActionBtn 
                icon={<Lightbulb />} 
                onClick={onRequestHint || (() => {})} 
                playClickSound={false}
                className="!rounded-lg flex" 
              />
              <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold w-4.5 h-4.5 flex items-center justify-center rounded-full border border-primary-brand">
                {hintsRemaining}
              </span>
            </div>

            {/* 4. Skip/Kick Button - Pre-mounted to eliminate layout shifts and DOM churn */}
            <div className={`shrink-0 ${onSkipTurn ? 'block' : 'hidden'}`}>
              <ActionBtn 
                icon={<FastForward />} 
                onClick={onSkipTurn || (() => {})} 
                className="!rounded-lg" 
              />
            </div>
          </div>

          {/* Colors scroll palette */}
          <div 
            ref={colorsScrollRef} 
            className="flex-1 overflow-x-auto select-none touch-pan-x no-scrollbar ml-[8px] sm:ml-[10px] -mr-2 sm:-mr-2.5 max-w-full py-0.5 rounded-lg border-[1.5px] border-[#8291A5]/60" 
            dir="ltr"
            style={{ scrollbarWidth: 'none' }}
          >
            <div className="flex flex-col gap-[3px] min-w-max pl-[4px] pr-2 sm:pr-2.5">
              <div className="flex gap-[3px]">
                {TOP_COLORS.map(c => (
                  <ColorBtn 
                    key={c} 
                    color={c} 
                    active={color===c && tool !== 'eraser'} 
                    onClick={() => { 
                      setColor(c); 
                      setActiveMenu(null); 
                      if (tool === 'eraser') changeTool('pencil'); 
                    }} 
                  />
                ))}
              </div>
              <div className="flex gap-[3px]">
                {BOT_COLORS.map(c => (
                  <ColorBtn 
                    key={c} 
                    color={c} 
                    active={color===c && tool !== 'eraser'} 
                    onClick={() => { 
                      setColor(c); 
                      setActiveMenu(null); 
                      if (tool === 'eraser') changeTool('pencil'); 
                    }} 
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      
    </div>
  );
};

// Sub components
const SwapIcon = ({ size = 22, strokeWidth = 2.5, className }: any) => {
  return (
    <div 
      className={`relative flex items-center justify-center text-current pointer-events-none ${className || ''}`}
      style={{ width: 40, height: 40 }}
    >
      <div className="absolute top-[1px] left-[1px]">
        <Pencil size={18} strokeWidth={strokeWidth} />
      </div>
      <div className="absolute bottom-[1px] right-[1px]">
        <Eraser size={18} strokeWidth={strokeWidth} />
      </div>
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 40 40"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M 37 18 A 14 14 0 0 0 23 4" />
        <path d="M 28 0 L 23 4 L 28 8" />
        <path d="M 3 22 A 14 14 0 0 0 17 36" />
        <path d="M 12 32 L 17 36 L 12 40" />
      </svg>
    </div>
  );
};

function ActionBtn({ icon, onClick, className = '', playClickSound = true, dataToolsToggle = false }: { icon: React.ReactNode, onClick: () => void, className?: string, playClickSound?: boolean, dataToolsToggle?: boolean }) {
  const lastPointerTimeRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    lastPointerTimeRef.current = Date.now();
    e.stopPropagation();
    if (playClickSound) {
      soundManager.play('buttonClick');
    }
    onClick();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (Date.now() - lastPointerTimeRef.current < 400) {
      e.preventDefault();
      return;
    }
    if (playClickSound) {
      soundManager.play('buttonClick');
    }
    onClick();
  };

  return (
    <button 
      type="button"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      data-tools-toggle={dataToolsToggle ? 'true' : undefined}
      className={`w-[45px] h-[45px] flex items-center justify-center rounded-lg border border-[#FFD334] ring-[1.5px] ring-[#8291A5]/60 bg-[#FFC801] text-[#0A1A38] hover:bg-[#EAB308] active:bg-[#EAB308] active:scale-95 transition-[transform,background-color] duration-100 ease-out focus:outline-none select-none touch-manipulation ${className}`}
    >
      {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<any>, { size: 22, strokeWidth: 2.5 }) : icon}
    </button>
  );
}

function SubToolBtn({ icon, active, onClick, className = '', disabled = false, keepToolsOpen = false, title, ariaLabel }: { icon: React.ReactNode, active?: boolean, onClick: () => void, className?: string, disabled?: boolean, keepToolsOpen?: boolean, title?: string, ariaLabel?: string }) {
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    soundManager.play('buttonClick');
    onClick();
  };

  return (
    <button 
      type="button"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel || title}
      data-keep-tools-open={keepToolsOpen ? 'true' : undefined}
      className={`w-11 h-11 flex items-center justify-center rounded-xl border ring-[1.5px] ring-[#8291A5]/60 transition-[transform,background-color,border-color,color] duration-100 ease-out active:scale-95 touch-manipulation
        ${disabled ? 'opacity-40 pointer-events-none' : ''}
        ${active 
          ? 'bg-[#FFC801] border-[#FFD334] text-[#0A1A38] hover:bg-[#EAB308]' 
          : 'bg-white/[0.06] border-white/10 text-[#E2E8F0] hover:bg-white/[0.13] hover:border-white/20 hover:text-white ' + className
        }`}
    >
      {React.cloneElement(icon as React.ReactElement<any>, { size: 21, strokeWidth: 2.5 })}
    </button>
  );
}

// 🛡️ Constitution Invariant: Elegant Gold Selection Ring (#D4AF37)
function ColorBtn({ color, active, onClick }: { key?: React.Key, color: string, active: boolean, onClick: () => void }) {
  const startCoordRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerTimeRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    startCoordRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!startCoordRef.current || e.button !== 0) return;
    const dx = Math.abs(e.clientX - startCoordRef.current.x);
    const dy = Math.abs(e.clientY - startCoordRef.current.y);
    startCoordRef.current = null;

    // Fast-tap with finger micro-slip tolerance (< 12px)
    if (dx < 12 && dy < 12) {
      lastPointerTimeRef.current = Date.now();
      onClick();
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (Date.now() - lastPointerTimeRef.current < 400) {
      e.preventDefault();
      return;
    }
    onClick();
  };

  return (
    <button 
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClick={handleClick}
      className={`w-[21px] h-[21px] flex-shrink-0 rounded-[4px] border transition-all duration-150 relative focus:outline-none select-none border-black/15 touch-manipulation`}
      style={{ backgroundColor: color }}
    >
      {active && (
        <span 
          className="absolute -inset-[3px] rounded-[6px] border-[1.5px] border-[#D4AF37] pointer-events-none z-10" 
        />
      )}
    </button>
  );
}
