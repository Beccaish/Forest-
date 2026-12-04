import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import homeHeroForestImg from '../assets/images/home_hero_enchanted_forest_1795774948240.jpg';
import { type SpeechSegment, useStorySpeech } from '../hooks/useStorySpeech';
import { HighlightedSpeechText } from './HighlightedSpeechText';
import { type DemoChapter, StoryVignetteCanvas } from './StoryVignetteCanvas';

interface OpeningStoryModalProps {
  visible: boolean;
  isTouchDevice: boolean;
  onClose: () => void;
  onStartGame: () => void;
  onStartWalkthrough?: () => void;
}

const STORY_PARAGRAPH_1 =
  'Deep among cozy mossy trees lives Luma, a kind little spirit made of starlight and morning mist. They belong to the whole forest, and they love looking after every leaf, puddle, and tiny creature.';

const STORY_PARAGRAPH_2 =
  'Lately, windy gusts blew bottles, cans, and wrappers onto the trails, leaving tiny hedgehogs, fawns, bunnies, otters, and songbirds scared and tired. Just like tidying a messy playroom and giving a friend a warm hug when they tumble, Luma walks the woods to pick up every piece of litter and help every animal feel safe again.';

const DEMO_STEPS: {
  id: DemoChapter;
  buttonLabel: string;
  caption: string;
}[] = [
  {
    id: 'trash',
    buttonLabel: '1. Trash',
    caption:
      'Walk or glide across bottles, cans, and wrappers to tidy the forest floor and earn Dewdrops for the Shop.',
  },
  {
    id: 'animals',
    buttonLabel: '2. Animals',
    caption:
      'Walk up to a tired hedgehog, fawn, bunny, otter, or songbird, press H or tap them to help them feel better and get a 5-second Safe Shield.',
  },
  {
    id: 'pulse',
    buttonLabel: '3. Pulse',
    caption:
      'Send a warm lantern pulse, press E or tap Pulse, to calm shadow wisps, light Spirit Lanterns, and wake the Sanctuary Tree.',
  },
];

interface ElementCardData {
  name: string;
  role: string;
  description: string;
  icon: React.ReactNode;
}

const FOREST_ELEMENTS: ElementCardData[] = [
  {
    name: 'Lumina Orbs',
    role: 'Firefly Light · +5 Dewdrops',
    description:
      'Little glowing balls of forest sunshine! Catch them to brighten the woods and earn Dewdrops for cozy outfits in the Shop.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#82ffeb" fillOpacity="0.28" />
        <circle cx="12" cy="12" r="5" fill="#d8fff9" stroke="#7cfce7" strokeWidth="1.4" />
        <circle cx="10.6" cy="10.6" r="1.6" fill="#ffffff" />
      </svg>
    ),
  },
  {
    name: 'Sun Blossoms',
    role: 'Heals Health Petals · +15 Dewdrops',
    description:
      'Like a warm hug after a tumble! Touching a golden blossom gently heals a missing Health Petal if a shadow wisp bumps Luma.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="6.5" r="3" fill="#ffd67a" />
        <circle cx="17" cy="10.5" r="3" fill="#ffae94" />
        <circle cx="15" cy="16.5" r="3" fill="#ffd67a" />
        <circle cx="9" cy="16.5" r="3" fill="#ffae94" />
        <circle cx="7" cy="10.5" r="3" fill="#ffd67a" />
        <circle cx="12" cy="12" r="2.6" fill="#fffbe0" />
      </svg>
    ),
  },
  {
    name: 'Prism Crystals',
    role: 'Prism Surge Speed · +20 Dewdrops',
    description:
      'Like putting on speedy sparkle shoes! Gives Luma a bright burst of speed to zip over puddles and across wide trails.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2.5L18.5 12L12 21.5L5.5 12L12 2.5Z"
          fill="#b4f5ff"
          fillOpacity="0.85"
          stroke="#ffffff"
          strokeWidth="1.4"
        />
        <path d="M12 5V19" stroke="#7fd4ff" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    name: 'Star Seeds',
    role: 'Cloud Triple Jump · +30 Dewdrops',
    description:
      'Like hopping across fluffy clouds! Lets Luma leap an extra time high in mid-air to reach secret treetop branches.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2.2L14.5 9.5L21.8 12L14.5 14.5L12 21.8L9.5 14.5L2.2 12L9.5 9.5L12 2.2Z"
          fill="#e2d4ff"
          stroke="#ffffff"
          strokeWidth="1.2"
        />
      </svg>
    ),
  },
  {
    name: 'Flying Flowers & Lilies',
    role: 'Sky Glide & High Leap · +20–25 Dewdrops',
    description:
      'Pink Flying Flowers, press F or tap Fly, float Luma smoothly like a dandelion seed, while springy lilies boost high jumps.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 19V11M12 11C8 11 5.5 8 7 5.5C9 4 11.5 7 12 11ZM12 11C16 11 18.5 8 17 5.5C15 4 12.5 7 12 11Z"
          stroke="#ff9ce3"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10.5" r="2.2" fill="#ffe6f8" />
      </svg>
    ),
  },
  {
    name: 'Spirit Lanterns & Dewdrops',
    role: 'Safe Checkpoints · Shop Rewards',
    description:
      'Lanterns work like cozy campfires that save your spot if you fall. Dewdrops spend in the Shop for fun capes, hats, and charms.',
    icon: (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="7"
          y="5.5"
          width="10"
          height="12.5"
          rx="2.5"
          fill="#ffe399"
          fillOpacity="0.88"
          stroke="#ffd166"
          strokeWidth="1.4"
        />
        <path d="M12 2.5V5.5M8.5 20.5H15.5" stroke="#c8ebe5" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
];

export const OpeningStoryModal: React.FC<OpeningStoryModalProps> = ({
  visible,
  isTouchDevice,
  onClose,
  onStartGame,
  onStartWalkthrough,
}) => {
  const [chapter, setChapter] = useState<DemoChapter>('trash');
  const [autoCycle, setAutoCycle] = useState(true);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const demoBoxRef = useRef<HTMLDivElement | null>(null);
  const storyIntroRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!visible) {
      stop();
    }
  }, [visible, stop]);

  useEffect(() => {
    if (!visible || !autoCycle || speaking) return;
    const timer = window.setInterval(() => {
      setChapter((prev) =>
        prev === 'trash' ? 'animals' : prev === 'animals' ? 'pulse' : 'trash'
      );
    }, 4200);
    return () => window.clearInterval(timer);
  }, [visible, autoCycle, speaking]);

  const segments: SpeechSegment[] = useMemo(() => {
    const list: SpeechSegment[] = [
      {
        id: 'story-1',
        text: STORY_PARAGRAPH_1,
        pauseAfterMs: 280,
        onEnter: () => {
          storyIntroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        },
      },
      {
        id: 'story-2',
        text: STORY_PARAGRAPH_2,
        pauseAfterMs: 360,
        onEnter: () => {
          storyIntroRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        },
      },
      ...FOREST_ELEMENTS.map((item, idx) => ({
        id: `card-${idx}`,
        text: `${item.name}. ${item.description}`,
        pauseAfterMs: 320,
        onEnter: () => {
          cardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
      })),
      ...DEMO_STEPS.map((step) => ({
        id: `demo-${step.id}`,
        text: step.caption,
        pauseAfterMs: 300,
        onEnter: () => {
          setAutoCycle(false);
          setChapter(step.id);
          demoBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        },
      })),
    ];
    return list;
  }, []);

  if (!visible) return null;

  const activeStep = DEMO_STEPS.find((s) => s.id === chapter) ?? DEMO_STEPS[0];

  const handleToggleSpeech = () => {
    if (speaking) {
      stop();
    } else {
      speakSegments(segments);
    }
  };

  const handleClose = () => {
    stop();
    onClose();
  };

  const handleStart = () => {
    stop();
    onStartGame();
  };

  const handleWalkthrough = () => {
    stop();
    onStartWalkthrough?.();
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#030d0b]/82 p-3 sm:p-5 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opening-story-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="relative flex w-full max-w-2xl max-h-[92dvh] flex-col overflow-hidden rounded-2xl border-[2px] border-[#c4a16a] bg-gradient-to-b from-[#0b241f]/98 to-[#051210]/98 shadow-[0_24px_60px_rgba(0,0,0,0.84),inset_0_0_0_2px_rgba(24,14,7,0.88),inset_0_0_0_3px_rgba(232,202,140,0.28)]">
        {/* Top Illustrated Woodland Header Banner */}
        <div className="relative shrink-0 overflow-hidden border-b border-[#c4a16a]/35 px-4 py-3.5 sm:px-6 sm:py-4">
          <img
            src={homeHeroForestImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#041411]/92 via-[#071f1a]/82 to-[#041411]/88"
          />

          <div className="relative z-10 flex items-start justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-medium text-[#ffe194] mb-0.5">
                Opening Story · Welcome to the Grove
              </p>
              <h2
                id="opening-story-title"
                className="font-display text-xl sm:text-2xl font-semibold text-[#f7f0de] leading-tight text-balance"
              >
                Luma &amp; the Whispering Forest
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  aria-label={speaking ? 'Stop reading story aloud' : 'Read story aloud'}
                  className={`min-h-[40px] flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3 py-2 text-xs font-medium shadow-[0_4px_10px_rgba(0,0,0,0.45)] transition-all hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7] ${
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
                  <span>{speaking ? 'Stop' : 'Read Aloud'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close story"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#c4a16a]/85 bg-[#362418]/90 text-[#f6ead3] shadow-[0_4px_10px_rgba(0,0,0,0.45)] transition-all hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5de9d]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Story + Interactive Highlighted Elements + Demo */}
        <div
          className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4"
          style={{ touchAction: 'pan-y' }}
        >
          {/* Story Narration Voice Selector */}
          {speechSupported && voices.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#c4a16a]/25 bg-[#071814]/80 px-3 py-2 text-xs text-[#bfe3dc]">
              <label htmlFor="story-narrator-voice" className="font-medium text-[#ffe194]">
                Storyteller Voice
              </label>
              <select
                id="story-narrator-voice"
                value={selectedVoiceURI}
                onChange={(e) => {
                  const nextURI = e.target.value;
                  setSelectedVoiceURI(nextURI);
                  if (speaking) {
                    stop();
                  }
                }}
                className="max-w-[230px] sm:max-w-[280px] truncate rounded-md border border-[#8de2c7]/45 bg-[#04110f] px-2.5 py-1 text-xs text-[#eafbf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7]"
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.label} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Child-Friendly Story with Word-by-Word Highlight */}
          <div
            ref={storyIntroRef}
            className={`space-y-2.5 rounded-xl border p-3.5 text-[13px] sm:text-sm leading-relaxed transition-all duration-300 ${
              activeSegmentId === 'story-1' || activeSegmentId === 'story-2'
                ? 'border-[#ffe194]/70 bg-[#0b2822]/90 shadow-[0_0_20px_rgba(124,252,231,0.18)]'
                : 'border-transparent bg-transparent p-0'
            }`}
          >
            <p className="text-[#daf0ea]">
              <HighlightedSpeechText
                text={STORY_PARAGRAPH_1}
                active={activeSegmentId === 'story-1'}
                wordRange={activeWordRange}
              />
            </p>
            <p className="text-[#c8e7e0]">
              <HighlightedSpeechText
                text={STORY_PARAGRAPH_2}
                active={activeSegmentId === 'story-2'}
                wordRange={activeWordRange}
              />
            </p>
          </div>

          {/* Lumina & All Forest Elements Cards with Active Spotlight Effect */}
          <div className="space-y-2.5">
            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#f5eedc]">
                Lumina &amp; Magical Forest Helpers
              </h3>
              <p className="text-xs text-[#a9d4cc]">
                As Luma travels across the five realms, friendly lights and plants pitch in to help:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FOREST_ELEMENTS.map((item, idx) => {
                const isCardActive = activeSegmentId === `card-${idx}`;
                const descOffset = item.name.length + 2;
                const titleWordRange =
                  isCardActive && activeWordRange && activeWordRange.start < item.name.length
                    ? activeWordRange
                    : null;
                const descWordRange =
                  isCardActive && activeWordRange && activeWordRange.start >= descOffset
                    ? {
                        start: activeWordRange.start - descOffset,
                        end: activeWordRange.end - descOffset,
                      }
                    : null;

                return (
                  <div
                    key={item.name}
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    data-card-reading={isCardActive ? 'true' : 'false'}
                    className={`relative overflow-hidden flex items-start gap-3 rounded-xl border p-3 transition-all duration-300 ${
                      isCardActive
                        ? 'scale-[1.018] border-[#ffe194] bg-gradient-to-br from-[#123d35]/95 via-[#0b2722]/95 to-[#081c18]/95 shadow-[0_0_24px_rgba(124,252,231,0.32),0_0_12px_rgba(255,225,148,0.28)]'
                        : 'border-[#c4a16a]/30 bg-[#081c18]/85'
                    }`}
                  >
                    {isCardActive && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#7cfce7] via-[#ffe194] to-[#7cfce7] animate-pulse"
                      />
                    )}
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-all duration-300 ${
                        isCardActive
                          ? 'border-[#ffe194] bg-[#0e322a] ring-2 ring-[#7cfce7]/45 shadow-[0_0_14px_rgba(255,225,148,0.38)]'
                          : 'border-[#c4a16a]/30 bg-[#04110f]'
                      }`}
                    >
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[13px] font-semibold text-[#f6eedb] leading-snug">
                          <HighlightedSpeechText
                            text={item.name}
                            active={Boolean(titleWordRange)}
                            wordRange={titleWordRange}
                          />
                        </div>
                        {isCardActive && (
                          <span
                            aria-hidden="true"
                            className="flex items-end gap-[2px] h-3 shrink-0"
                          >
                            <span className="w-[2px] h-2 bg-[#ffe194] rounded-full animate-pulse" />
                            <span className="w-[2px] h-3 bg-[#7cfce7] rounded-full animate-pulse" />
                            <span className="w-[2px] h-1.5 bg-[#ffe194] rounded-full animate-pulse" />
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-[#8ef7e6] mb-1">
                        {item.role}
                      </div>
                      <p className="text-xs leading-relaxed text-[#c3e3dc]">
                        <HighlightedSpeechText
                          text={item.description}
                          active={Boolean(descWordRange)}
                          wordRange={descWordRange}
                        />
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Short Animated How-To Demo */}
          <div
            ref={demoBoxRef}
            className={`rounded-xl border p-3 sm:p-4 space-y-3 transition-all duration-300 ${
              activeSegmentId?.startsWith('demo-')
                ? 'border-[#ffe194] bg-[#0b2822]/92 shadow-[0_0_22px_rgba(124,252,231,0.28)]'
                : 'border-[#c4a16a]/35 bg-[#081c18]/85'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm sm:text-base font-semibold text-[#f5eedc]">
                Short How-To Demo
              </h3>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#04110f] p-1 border border-[#c4a16a]/25">
                {DEMO_STEPS.map((step) => {
                  const active = chapter === step.id;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setAutoCycle(false);
                        setChapter(step.id);
                      }}
                      className={`min-h-[32px] whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-[11px] sm:text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7] ${
                        active
                          ? 'bg-[#1a564c] text-[#f4fffc] shadow-sm'
                          : 'text-[#a5cdc5] hover:text-[#e9fbf8]'
                      }`}
                    >
                      {step.buttonLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <StoryVignetteCanvas
              mode="demo"
              chapter={chapter}
              className="h-[118px] sm:h-[132px] w-full"
            />

            <p className="text-xs sm:text-[13px] leading-relaxed text-[#d7efe9]">
              <HighlightedSpeechText
                text={activeStep.caption}
                active={activeSegmentId === `demo-${chapter}`}
                wordRange={activeWordRange}
              />
            </p>
          </div>

          {/* Concise Controls Reference */}
          <div className="border-t border-[#c4a16a]/25 pt-3 text-xs text-[#b7ddd6] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <span className="font-medium text-[#ffe194]">
              {isTouchDevice ? 'Touch Controls' : 'Controls'}
            </span>
            <span>
              {isTouchDevice
                ? 'On-screen arrows move & jump · Tap Pulse for light · Tap sick animals to help'
                : 'A / D or Arrows move · Space jump · E light pulse · F fly flower · H help animals'}
            </span>
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#c4a16a]/30 bg-[#051411]/95 px-4 py-3 sm:px-6">
          {onStartWalkthrough ? (
            <button
              type="button"
              onClick={handleWalkthrough}
              className="min-h-[44px] flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#8de2c7]/75 bg-gradient-to-b from-[#174b45] to-[#0c2b28] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#e9fbf8] shadow-[0_4px_10px_rgba(0,0,0,0.45)] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#ffe194]" aria-hidden="true" />
              <span>Home Walkthrough</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] whitespace-nowrap shrink-0 rounded-lg border border-[#c9a66b]/85 bg-gradient-to-b from-[#553d2b] to-[#312014] px-5 py-2 text-xs sm:text-sm font-medium text-[#f5ead4] shadow-[0_4px_10px_rgba(0,0,0,0.45)] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5de9d]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleStart}
              className="min-h-[44px] whitespace-nowrap shrink-0 rounded-lg border border-[#8de2c7] bg-gradient-to-b from-[#237a66] to-[#134c3f] px-6 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_6px_14px_rgba(0,0,0,0.45),inset_0_0_0_2px_rgba(9,32,27,0.68),inset_0_0_0_3px_rgba(165,243,225,0.3)] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6fffb]"
            >
              Start Game
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
