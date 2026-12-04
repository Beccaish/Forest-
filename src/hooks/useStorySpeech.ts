import { useCallback, useEffect, useRef, useState } from 'react';

export interface StoryVoiceOption {
  voiceURI: string;
  label: string;
  lang: string;
  isNaturalOrEnhanced: boolean;
}

export interface SpeechSegment {
  id: string;
  text: string;
  pauseAfterMs?: number;
  onEnter?: () => void;
}

export interface WordRange {
  start: number;
  end: number;
}

const ROBOTIC_VOICE_RE =
  /espeak|festival|mbrola|flite|fred|albert|zarvox|trinoids|whisper|bad news|good news|bahh|bells|boing|bubbles|cellos|deranged|hysterical|organ|superstar|wobble|compact|eloquence/i;

const NEURAL_ENHANCED_RE =
  /natural|neural|online|wavenet|studio|enhanced|premium|siri/i;

const HAZEL_VOICE_RE = /\bhazel\b/i;

const WARM_STORY_VOICE_RE =
  /hazel|ava|emma|aria|jenny|ana|libby|sonia|samantha|karen|moira|tessa|serena|fiona|martha|allison|olivia|chloe|google uk english female|google us english/i;

function scoreVoice(voice: SpeechSynthesisVoice): number {
  const name = voice.name || '';
  const lang = (voice.lang || '').toLowerCase();
  if (!lang.startsWith('en')) return -1000;
  if (ROBOTIC_VOICE_RE.test(name)) return -500;

  let score = 0;
  if (HAZEL_VOICE_RE.test(name)) score += 260;
  if (NEURAL_ENHANCED_RE.test(name)) score += 120;
  if (WARM_STORY_VOICE_RE.test(name)) score += 70;
  if (/female|woman/i.test(name)) score += 25;
  if (/google uk english female/i.test(name)) score += 45;
  if (lang === 'en-gb') score += 22;
  if (lang === 'en-us') score += 15;
  if (!voice.localService && NEURAL_ENHANCED_RE.test(name)) score += 20;
  if (voice.default) score += 4;
  return score;
}

function cleanVoiceLabel(voice: SpeechSynthesisVoice): string {
  return voice.name
    .replace(/\s*\(Natural\)/i, ' · Natural')
    .replace(/Microsoft\s+/i, '')
    .replace(/\s+Online/i, '')
    .replace(/\s*-\s*English.*$/i, '')
    .trim();
}

function normalizeSentenceForSpeech(raw: string): string {
  return raw
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/(\d+)\s*s\b/g, '$1 seconds')
    .replace(/\+(\d+)/g, 'plus $1')
    .replace(/(\d+)\s*[–-]\s*(\d+)/g, '$1 to $2')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

interface TextWordToken {
  start: number;
  end: number;
  text: string;
}

function tokenizeWords(text: string): TextWordToken[] {
  const tokens: TextWordToken[] = [];
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    tokens.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
    });
  }
  return tokens;
}

function wordDurationMs(word: string, rate: number): number {
  const clean = word.replace(/[^a-zA-Z0-9]/g, '');
  const len = clean.length;
  const baseMs = 175 + len * 42;
  const punctuationPause = /[.!?]$/.test(word) ? 180 : /[,;:—]$/.test(word) ? 95 : 0;
  return (baseMs + punctuationPause) / Math.max(0.6, rate);
}

/**
 * Maps a spoken-string character offset (from SpeechSynthesisEvent.charIndex on normalized text)
 * back to the best-matching original token index in the visible text.
 */
function buildNormalizedMapping(original: string): {
  spokenText: string;
  tokenStarts: number[];
  originalTokens: TextWordToken[];
} {
  const originalTokens = tokenizeWords(original);
  const spokenParts: string[] = [];
  const tokenStarts: number[] = [];
  let cursor = 0;

  for (let i = 0; i < originalTokens.length; i++) {
    const rawWord = originalTokens[i].text;
    let spokenWord = normalizeSentenceForSpeech(rawWord);
    if (!spokenWord) spokenWord = rawWord;

    if (i > 0) {
      spokenParts.push(' ');
      cursor += 1;
    }
    tokenStarts.push(cursor);
    spokenParts.push(spokenWord);
    cursor += spokenWord.length;
  }

  return {
    spokenText: spokenParts.join(''),
    tokenStarts,
    originalTokens,
  };
}

const STORY_VOICE_KEY = 'whispering_grove_story_voice_v1';

function loadSavedVoiceURI(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(STORY_VOICE_KEY) || '';
    }
  } catch {
    // Ignore storage errors
  }
  return '';
}

export function useStorySpeech() {
  const [supported] = useState(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
  );
  const [speaking, setSpeaking] = useState(false);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [activeWordRange, setActiveWordRange] = useState<WordRange | null>(null);
  const [voices, setVoices] = useState<StoryVoiceOption[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURIState] = useState<string>(loadSavedVoiceURI);

  const rawVoicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const selectedVoiceURIRef = useRef<string>(selectedVoiceURI);
  const sessionIdRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const setSelectedVoiceURI = useCallback((uri: string) => {
    selectedVoiceURIRef.current = uri;
    setSelectedVoiceURIState(uri);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORY_VOICE_KEY, uri);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    selectedVoiceURIRef.current = selectedVoiceURI;
  }, [selectedVoiceURI]);

  useEffect(() => {
    if (!supported) return;

    const loadVoices = () => {
      try {
        const all = window.speechSynthesis.getVoices() || [];
        const ranked = all
          .map((voice) => ({ voice, score: scoreVoice(voice) }))
          .filter((entry) => entry.score > -400)
          .sort((a, b) => b.score - a.score);

        rawVoicesRef.current = ranked.map((r) => r.voice);
        const options: StoryVoiceOption[] = ranked.map((r) => ({
          voiceURI: r.voice.voiceURI,
          label: cleanVoiceLabel(r.voice),
          lang: r.voice.lang,
          isNaturalOrEnhanced:
            NEURAL_ENHANCED_RE.test(r.voice.name) || HAZEL_VOICE_RE.test(r.voice.name),
        }));
        setVoices(options);

        if (
          options.length > 0 &&
          (!selectedVoiceURIRef.current ||
            !options.some((o) => o.voiceURI === selectedVoiceURIRef.current))
        ) {
          selectedVoiceURIRef.current = options[0].voiceURI;
          setSelectedVoiceURIState(options[0].voiceURI);
        }
      } catch {
        // Ignore voice enumeration errors
      }
    };

    loadVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', loadVoices);
      return () => {
        synth.removeEventListener('voiceschanged', loadVoices);
      };
    }
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = loadVoices;
    return () => {
      if (synth.onvoiceschanged === loadVoices) {
        synth.onvoiceschanged = prevHandler ?? null;
      }
    };
  }, [supported]);

  const clearTimers = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    clearTimers();
    activeUtteranceRef.current = null;
    setSpeaking(false);
    setActiveSegmentId(null);
    setActiveWordRange(null);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancel errors
    }
  }, [clearTimers]);

  const speakSegments = useCallback(
    (segments: SpeechSegment[], onAllDone?: () => void) => {
      if (!supported) return;
      const validSegments = segments.filter((s) => s.text.trim().length > 0);
      if (validSegments.length === 0) return;

      try {
        sessionIdRef.current += 1;
        const sessionId = sessionIdRef.current;
        clearTimers();
        window.speechSynthesis.cancel();

        const chosenVoice =
          rawVoicesRef.current.find((v) => v.voiceURI === selectedVoiceURIRef.current) ||
          rawVoicesRef.current[0] ||
          null;

        const isNatural = chosenVoice
          ? NEURAL_ENHANCED_RE.test(chosenVoice.name) ||
            HAZEL_VOICE_RE.test(chosenVoice.name) ||
            /google/i.test(chosenVoice.name)
          : false;

        const rate = isNatural ? 0.91 : 0.88;
        const pitch = isNatural ? 1.0 : 1.02;

        setSpeaking(true);

        const speakSegmentAt = (index: number) => {
          if (sessionIdRef.current !== sessionId) return;
          if (index >= validSegments.length) {
            clearTimers();
            activeUtteranceRef.current = null;
            setSpeaking(false);
            setActiveSegmentId(null);
            setActiveWordRange(null);
            onAllDone?.();
            return;
          }

          const segment = validSegments[index];
          segment.onEnter?.();
          setActiveSegmentId(segment.id);

          const { spokenText, tokenStarts, originalTokens } = buildNormalizedMapping(segment.text);
          if (originalTokens.length === 0) {
            speakSegmentAt(index + 1);
            return;
          }

          let currentTokenIdx = 0;
          let gotNativeBoundary = false;

          setActiveWordRange({
            start: originalTokens[0].start,
            end: originalTokens[0].end,
          });

          const scheduleFallbackStep = () => {
            if (fallbackTimerRef.current !== null) {
              window.clearTimeout(fallbackTimerRef.current);
              fallbackTimerRef.current = null;
            }
            if (sessionIdRef.current !== sessionId || gotNativeBoundary) return;
            if (currentTokenIdx + 1 >= originalTokens.length) return;

            const delay = wordDurationMs(originalTokens[currentTokenIdx].text, rate);
            fallbackTimerRef.current = window.setTimeout(() => {
              if (sessionIdRef.current !== sessionId || gotNativeBoundary) return;
              currentTokenIdx = Math.min(originalTokens.length - 1, currentTokenIdx + 1);
              const tok = originalTokens[currentTokenIdx];
              setActiveWordRange({ start: tok.start, end: tok.end });
              scheduleFallbackStep();
            }, delay);
          };

          const utterance = new SpeechSynthesisUtterance(spokenText);
          utterance.lang = chosenVoice?.lang || 'en-GB';
          if (chosenVoice) {
            utterance.voice = chosenVoice;
          }
          utterance.rate = rate;
          utterance.pitch = pitch;
          utterance.volume = 1;

          utterance.onstart = () => {
            if (sessionIdRef.current !== sessionId) return;
            setSpeaking(true);
            setActiveSegmentId(segment.id);
            setActiveWordRange({
              start: originalTokens[0].start,
              end: originalTokens[0].end,
            });
            scheduleFallbackStep();
          };

          utterance.onboundary = (event) => {
            if (sessionIdRef.current !== sessionId) return;
            if (typeof event.charIndex !== 'number') return;
            gotNativeBoundary = true;
            if (fallbackTimerRef.current !== null) {
              window.clearTimeout(fallbackTimerRef.current);
              fallbackTimerRef.current = null;
            }

            let bestIdx = 0;
            for (let i = 0; i < tokenStarts.length; i++) {
              if (tokenStarts[i] <= event.charIndex) {
                bestIdx = i;
              } else {
                break;
              }
            }
            currentTokenIdx = bestIdx;
            const tok = originalTokens[bestIdx];
            setActiveWordRange({ start: tok.start, end: tok.end });
          };

          utterance.onend = () => {
            if (sessionIdRef.current !== sessionId) return;
            clearTimers();
            activeUtteranceRef.current = null;
            setActiveWordRange(null);

            const pauseMs = segment.pauseAfterMs ?? 240;
            if (index + 1 >= validSegments.length) {
              setSpeaking(false);
              setActiveSegmentId(null);
              onAllDone?.();
              return;
            }
            pauseTimerRef.current = window.setTimeout(() => {
              pauseTimerRef.current = null;
              speakSegmentAt(index + 1);
            }, pauseMs);
          };

          utterance.onerror = () => {
            if (sessionIdRef.current !== sessionId) return;
            clearTimers();
            activeUtteranceRef.current = null;
            setSpeaking(false);
            setActiveSegmentId(null);
            setActiveWordRange(null);
          };

          activeUtteranceRef.current = utterance;
          window.speechSynthesis.speak(utterance);
        };

        speakSegmentAt(0);
      } catch {
        setSpeaking(false);
        setActiveSegmentId(null);
        setActiveWordRange(null);
      }
    },
    [clearTimers, supported]
  );

  const speak = useCallback(
    (text: string) => {
      const paragraphs = text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      speakSegments(
        paragraphs.map((p, idx) => ({
          id: `para-${idx}`,
          text: p,
          pauseAfterMs: 280,
        }))
      );
    },
    [speakSegments]
  );

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    supported,
    speaking,
    activeSegmentId,
    activeWordRange,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    speak,
    speakSegments,
    stop,
  };
}
