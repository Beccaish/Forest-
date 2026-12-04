import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Play,
  Pause,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStorySpeech } from '../hooks/useStorySpeech';
import { HighlightedSpeechText } from './HighlightedSpeechText';

export interface WalkthroughStep {
  id: string;
  targetId: string;
  title: string;
  description: string;
}

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'title',
    targetId: 'tour-title',
    title: 'Welcome to Whispering Forest',
    description:
      'This is your forest home screen! Here Luma sets out to collect glowing Lumina Orbs, tidy up litter, and help tired woodland animals across five peaceful realms.',
  },
  {
    id: 'realms',
    targetId: 'tour-realms',
    title: 'Choose Any of the Five Realms',
    description:
      'Tap a realm plaque to pick where you want to explore next. Levels one through four are side-scrolling worlds, while Level five takes you forward along a sunny three-dimensional forest trail.',
  },
  {
    id: 'start',
    targetId: 'tour-start',
    title: 'Start Game & Continue',
    description:
      'Press Start Game to begin exploring your chosen realm right away. Whenever you save at a Spirit Lantern, a Continue button appears here so you can jump right back in.',
  },
  {
    id: 'shop',
    targetId: 'tour-shop',
    title: 'Visit the Grove Shop',
    description:
      'Every Lumina Orb, Sun Blossom, and piece of trash rewards you with sparkling Dewdrops. Spend them in the Shop on cozy hats, glowing cloaks, charms, and extra helpers.',
  },
  {
    id: 'story',
    targetId: 'tour-story',
    title: 'Story & Element Guide',
    description:
      'Tap Story anytime to reopen Luma’s storybook, see how each glowing helper like Star Seeds and Prism Crystals works, and watch the animated how-to demo.',
  },
  {
    id: 'topbar',
    targetId: 'tour-topbar',
    title: 'Play Offline, Sound & Settings',
    description:
      'Up in this top bar you can download the game to play offline on Android, adjust music and sound effect volume, or open Settings to customize touch controls.',
  },
  {
    id: 'controls',
    targetId: 'tour-controls',
    title: 'Quick Trail Controls',
    description:
      'This parchment scroll reminds you of the main moves: glide or jump across trails, send a warm Light Pulse with E, walk over trash to clean it, and press H or tap animals to help them for a five-second Safe Shield.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface HomeWalkthroughProps {
  visible: boolean;
  onClose: () => void;
}

export const HomeWalkthrough: React.FC<HomeWalkthroughProps> = ({ visible, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;

  const {
    supported: speechSupported,
    speaking,
    activeSegmentId,
    activeWordRange,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    speakSegments,
    stop,
  } = useStorySpeech();

  const currentStep = WALKTHROUGH_STEPS[stepIdx] ?? WALKTHROUGH_STEPS[0];

  const measureTarget = useCallback((targetId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.querySelector<HTMLElement>(`[data-tour-id="${targetId}"]`);
    if (!el) {
      setSpotlight(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(4, rect.left - pad);
    const top = Math.max(4, rect.top - pad);
    const right = Math.min(vw - 4, rect.right + pad);
    const bottom = Math.min(vh - 4, rect.bottom + pad);
    setSpotlight({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
    });
    setViewportSize({ w: vw, h: vh });
  }, []);

  // Reset to step 0 when walkthrough becomes visible
  useEffect(() => {
    if (visible) {
      setStepIdx(0);
    } else {
      stop();
      setSpotlight(null);
    }
  }, [visible, stop]);

  // Focus & track spotlight target rect when step changes or viewport resizes
  useEffect(() => {
    if (!visible) return;
    const el = document.querySelector<HTMLElement>(
      `[data-tour-id="${currentStep.targetId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
    measureTarget(currentStep.targetId);

    const t1 = window.setTimeout(() => measureTarget(currentStep.targetId), 120);
    const t2 = window.setTimeout(() => measureTarget(currentStep.targetId), 320);

    const onReflow = () => measureTarget(currentStep.targetId);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [visible, currentStep.targetId, measureTarget]);

  // Speak current walkthrough step automatically on step change
  useEffect(() => {
    if (!visible || !speechSupported) return;
    const stepText = `${currentStep.title}. ${currentStep.description}`;
    speakSegments(
      [
        {
          id: `tour-${currentStep.id}`,
          text: stepText,
          pauseAfterMs: 420,
        },
      ],
      () => {
        if (autoAdvanceRef.current && stepIdx < WALKTHROUGH_STEPS.length - 1) {
          setStepIdx((prev) => Math.min(WALKTHROUGH_STEPS.length - 1, prev + 1));
        }
      }
    );
  }, [visible, speechSupported, stepIdx, currentStep.id, currentStep.title, currentStep.description, speakSegments]);

  const handleClose = useCallback(() => {
    stop();
    onClose();
  }, [stop, onClose]);

  const handleSpeakCurrent = () => {
    if (speaking) {
      stop();
      return;
    }
    const stepText = `${currentStep.title}. ${currentStep.description}`;
    speakSegments(
      [
        {
          id: `tour-${currentStep.id}`,
          text: stepText,
          pauseAfterMs: 420,
        },
      ],
      () => {
        if (autoAdvanceRef.current && stepIdx < WALKTHROUGH_STEPS.length - 1) {
          setStepIdx((prev) => Math.min(WALKTHROUGH_STEPS.length - 1, prev + 1));
        }
      }
    );
  };

  // Word-range offset split for step title vs step description
  const segId = `tour-${currentStep.id}`;
  const isSegActive = activeSegmentId === segId;
  const titleWordRange = useMemo(() => {
    if (!isSegActive || !activeWordRange) return null;
    if (activeWordRange.start < currentStep.title.length) return activeWordRange;
    return null;
  }, [isSegActive, activeWordRange, currentStep.title.length]);

  const descWordRange = useMemo(() => {
    if (!isSegActive || !activeWordRange) return null;
    const offset = currentStep.title.length + 2;
    if (activeWordRange.start >= offset) {
      return {
        start: activeWordRange.start - offset,
        end: activeWordRange.end - offset,
      };
    }
    return null;
  }, [isSegActive, activeWordRange, currentStep.title.length]);

  if (!visible || typeof document === 'undefined') return null;

  // Place card cleanly so it avoids covering the spotlighted section
  const placeCardAtTop =
    spotlight !== null &&
    spotlight.top + spotlight.height / 2 > viewportSize.h * 0.52;

  return createPortal(
    <div
      className="fixed inset-0 z-40 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-step-title"
    >
      {/* Interactive backdrop if user clicks outside */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`absolute inset-0 transition-opacity duration-300 ${
          spotlight ? 'bg-transparent' : 'bg-[#020a08]/80 backdrop-blur-[2px]'
        }`}
      />

      {/* Glowing Spotlight Cutout Over Active Home Section */}
      {spotlight && (
        <div
          aria-hidden="true"
          style={{
            top: `${spotlight.top}px`,
            left: `${spotlight.left}px`,
            width: `${spotlight.width}px`,
            height: `${spotlight.height}px`,
            boxShadow:
              '0 0 0 9999px rgba(2, 10, 8, 0.78), 0 0 28px rgba(124, 252, 231, 0.55), inset 0 0 18px rgba(255, 225, 148, 0.25)',
          }}
          className="pointer-events-none fixed z-40 rounded-xl border-2 border-[#ffe194] transition-all duration-300 ease-out"
        />
      )}

      {/* Walkthrough Floating Guide Card */}
      <div
        className={`fixed left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 px-0 transition-all duration-300 ${
          placeCardAtTop
            ? 'top-[max(0.75rem,env(safe-area-inset-top))]'
            : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
        }`}
      >
        <div className="rounded-2xl border-[2px] border-[#c4a16a] bg-gradient-to-b from-[#0b2520]/98 to-[#051311]/98 p-4 sm:p-5 shadow-[0_22px_54px_rgba(0,0,0,0.88),inset_0_0_0_2px_rgba(24,14,7,0.85),inset_0_0_0_3px_rgba(232,202,140,0.28)]">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#ffe194] mb-0.5">
                <Compass className="h-3.5 w-3.5 text-[#7cfce7] shrink-0" aria-hidden="true" />
                <span>
                  Home Walkthrough · Step {stepIdx + 1} of {WALKTHROUGH_STEPS.length}
                </span>
              </div>
              <h2
                id="walkthrough-step-title"
                className="font-display text-lg sm:text-xl font-semibold text-[#f7f0de] leading-snug"
              >
                <HighlightedSpeechText
                  text={currentStep.title}
                  active={Boolean(titleWordRange)}
                  wordRange={titleWordRange}
                />
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {speechSupported && (
                <button
                  type="button"
                  onClick={handleSpeakCurrent}
                  aria-label={speaking ? 'Pause voice walkthrough' : 'Read walkthrough step'}
                  className={`min-h-[38px] flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7] ${
                    speaking
                      ? 'border-[#ffe194] bg-gradient-to-b from-[#6b4d2e] to-[#3f2a15] text-[#fff2c6]'
                      : 'border-[#8de2c7]/80 bg-gradient-to-b from-[#1a564f] to-[#0f3430] text-[#e9fbf8]'
                  }`}
                >
                  {speaking ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#ffe194]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#7cfce7]" aria-hidden="true" />
                  )}
                  <span>{speaking ? 'Mute' : 'Speak'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close walkthrough"
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-[#c4a16a]/85 bg-[#362418]/90 text-[#f6ead3] transition-all hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5de9d]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Highlighted Description Copy */}
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#d7efe9] mb-3">
            <HighlightedSpeechText
              text={currentStep.description}
              active={Boolean(descWordRange)}
              wordRange={descWordRange}
            />
          </p>

          {/* Optional Voice Switcher if device offers multiple voices */}
          {speechSupported && voices.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#c4a16a]/25 bg-[#071814]/85 px-2.5 py-1.5 text-[11px] text-[#bfe3dc] mb-3">
              <label htmlFor="walkthrough-voice" className="font-medium text-[#ffe194]">
                Guide Voice
              </label>
              <select
                id="walkthrough-voice"
                value={selectedVoiceURI}
                onChange={(e) => {
                  setSelectedVoiceURI(e.target.value);
                  stop();
                }}
                className="max-w-[220px] truncate rounded border border-[#8de2c7]/45 bg-[#04110f] px-2 py-0.5 text-[11px] text-[#eafbf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7]"
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.label} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Step Dots Progress */}
          <div className="flex items-center justify-center gap-1.5 mb-3" aria-hidden="true">
            {WALKTHROUGH_STEPS.map((step, idx) => (
              <span
                key={step.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-5 bg-[#ffe194]'
                    : idx < stepIdx
                      ? 'w-2 bg-[#7cfce7]'
                      : 'w-2 bg-[#375c55]'
                }`}
              />
            ))}
          </div>

          {/* Controls Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#c4a16a]/25">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoAdvance((v) => !v)}
                className={`min-h-[38px] flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                  autoAdvance
                    ? 'border-[#8de2c7]/70 bg-[#144038] text-[#dffcf6]'
                    : 'border-[#c4a16a]/50 bg-[#0b1f1c] text-[#a7ccc4]'
                }`}
              >
                {autoAdvance ? (
                  <Pause className="h-3 w-3 text-[#7cfce7]" aria-hidden="true" />
                ) : (
                  <Play className="h-3 w-3 text-[#ffe194]" aria-hidden="true" />
                )}
                <span>{autoAdvance ? 'Auto: On' : 'Auto: Off'}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="min-h-[38px] whitespace-nowrap shrink-0 rounded-lg border border-[#c9a66b]/85 bg-gradient-to-b from-[#553d2b] to-[#312014] px-3 py-1.5 text-xs font-medium text-[#f5ead4] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5de9d]"
              >
                Close Walkthrough
              </button>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                aria-label="Previous walkthrough step"
                className="min-h-[38px] flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#c4a16a]/70 bg-[#1b2c27] px-3 py-1.5 text-xs font-medium text-[#f2ead7] disabled:opacity-40 transition-all hover:brightness-110"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>

              {stepIdx < WALKTHROUGH_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(WALKTHROUGH_STEPS.length - 1, i + 1))}
                  className="min-h-[38px] flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#8de2c7] bg-gradient-to-b from-[#237a66] to-[#134c3f] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:brightness-110"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[38px] whitespace-nowrap shrink-0 rounded-lg border border-[#8de2c7] bg-gradient-to-b from-[#237a66] to-[#134c3f] px-4 py-1.5 text-xs font-semibold text-white transition-all hover:brightness-110"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
