import React from 'react';
import type { WordRange } from '../hooks/useStorySpeech';

interface HighlightedSpeechTextProps {
  text: string;
  active: boolean;
  wordRange: WordRange | null;
  activeWordClassName?: string;
  spokenWordClassName?: string;
}

export const HighlightedSpeechText: React.FC<HighlightedSpeechTextProps> = ({
  text,
  active,
  wordRange,
  activeWordClassName = 'rounded-[3px] bg-[#ffe38f]/30 text-[#fffbe0] shadow-[0_0_10px_rgba(255,227,143,0.42)] px-[2px] -mx-[2px]',
  spokenWordClassName = 'text-[#effcf9]',
}) => {
  if (!active || !wordRange) {
    return <>{text}</>;
  }

  const start = Math.max(0, Math.min(text.length, wordRange.start));
  const end = Math.max(start, Math.min(text.length, wordRange.end));

  const before = text.slice(0, start);
  const current = text.slice(start, end);
  const after = text.slice(end);

  return (
    <>
      {before && <span className={spokenWordClassName}>{before}</span>}
      {current && (
        <span className={`inline transition-colors duration-100 ${activeWordClassName}`}>
          {current}
        </span>
      )}
      {after}
    </>
  );
};
