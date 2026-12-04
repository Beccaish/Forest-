import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'modal-grid';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'topbar',
  className = '',
}) => {
  const {
    isInstallable,
    isInstalled,
    isAndroid,
    isIOS,
    isInIframe,
    offlineReady,
    preparingOffline,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install UI when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (!isInstallable) {
      setShowGuide(true);
      void install();
      return;
    }
    const result = await install();
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === 'topbar'
      ? 'min-h-[40px] flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#8de2c7]/80 bg-gradient-to-b from-[#1f5e58] to-[#103734] px-3 sm:px-3.5 py-2 text-xs font-medium text-[#e9fbf8] shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_0_0_2px_rgba(9,28,27,0.65),inset_0_1px_0_rgba(165,243,225,0.22)] hover:brightness-110 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7]'
      : 'min-h-[44px] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#8de2c7]/80 bg-gradient-to-b from-[#1f5e58] to-[#103734] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#e9fbf8] shadow-[0_4px_10px_rgba(0,0,0,0.45),inset_0_0_0_2px_rgba(9,28,27,0.72)] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cfce7]';

  const label = isInstallable
    ? 'Download App'
    : variant === 'topbar'
      ? 'Play Offline'
      : 'Download to Play Offline';

  return (
    <>
      <button type="button" onClick={handleClick} className={`${buttonClass} ${className}`}>
        <Download className="h-3.5 w-3.5 text-[#7cfce7] shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#030d0b]/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-offline-guide-title"
          >
          <div className="relative my-auto w-full max-w-sm rounded-2xl border-[2px] border-[#c4a16a] bg-gradient-to-b from-[#0b231e]/98 to-[#061412]/98 p-5 sm:p-6 text-left shadow-[0_22px_54px_rgba(0,0,0,0.78),inset_0_0_0_2px_rgba(24,14,7,0.85),inset_0_0_0_3px_rgba(232,202,140,0.3)]">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close offline guide"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md border border-[#c4a16a]/60 bg-[#3a2618]/90 text-[#f5ead4] hover:brightness-110"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2.5 pr-8">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#8de2c7]/60 bg-[#14433d]">
                <Smartphone className="h-5 w-5 text-[#7cfce7]" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id="pwa-offline-guide-title"
                  className="font-display text-lg font-semibold text-[#f5eedc]"
                >
                  Play Whispering Forest Offline
                </h3>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#7cfce7]/35 bg-[#0f312b] px-3 py-2 text-xs text-[#c8f5ed]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#7cfce7]" aria-hidden="true" />
              <span>
                {preparingOffline
                  ? 'Caching game levels and artwork for offline play...'
                  : offlineReady
                    ? 'Game files cached — ready to play offline once installed!'
                    : 'Open directly in Chrome on Android to download for offline play.'}
              </span>
            </div>

            {isIOS ? (
              <ol className="mt-3.5 space-y-2 text-xs sm:text-[13px] leading-relaxed text-[#d9ede8]">
                <li>
                  1. Tap the <strong className="text-[#ffe194]">Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  2. Scroll down and tap{' '}
                  <strong className="text-[#ffe194]">Add to Home Screen</strong>.
                </li>
                <li>3. Launch Whispering Forest from your home screen anytime offline.</li>
              </ol>
            ) : (
              <ol className="mt-3.5 space-y-2 text-xs sm:text-[13px] leading-relaxed text-[#d9ede8]">
                {isInIframe && (
                  <li>
                    1. Open the game link directly in{' '}
                    <strong className="text-[#ffe194]">Chrome</strong> (outside the preview frame).
                  </li>
                )}
                <li>
                  {isInIframe ? '2.' : '1.'} On {isAndroid ? 'Android Chrome' : 'Chrome / Android'}, tap the{' '}
                  <strong className="text-[#ffe194]">⋮ Menu</strong> in the top-right corner.
                </li>
                <li>
                  {isInIframe ? '3.' : '2.'} Tap{' '}
                  <strong className="text-[#ffe194]">Add to Home screen</strong> or{' '}
                  <strong className="text-[#ffe194]">Install app</strong>.
                </li>
                <li>
                  {isInIframe ? '4.' : '3.'} Open Whispering Forest from your Android app icon to play fullscreen with no internet required.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[42px] rounded-lg border border-[#8de2c7] bg-gradient-to-b from-[#237a66] to-[#134c3f] px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)] hover:brightness-110 transition-all"
            >
              Got It
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
