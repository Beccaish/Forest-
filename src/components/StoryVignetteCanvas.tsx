import React, { useEffect, useRef } from 'react';

export type DemoChapter = 'trash' | 'animals' | 'pulse';

interface StoryVignetteCanvasProps {
  mode: 'demo' | 'victory';
  chapter?: DemoChapter;
  accentHex?: string;
  particleHex?: string;
  backdropImg?: string;
  className?: string;
}

function drawSpiritCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  shieldActive: boolean,
  accentHex: string
) {
  const bob = Math.sin(time * 3.4) * 2.5;
  const cy = y + bob;

  ctx.save();

  // Flowing luminous scarf tail
  ctx.beginPath();
  ctx.moveTo(x - 4, cy + 2);
  ctx.quadraticCurveTo(x - 18, cy + 4 + Math.sin(time * 5) * 4, x - 30, cy - 1 + Math.cos(time * 4) * 3);
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(124, 252, 231, 0.72)';
  ctx.stroke();

  // Soft outer aura
  const aura = ctx.createRadialGradient(x, cy, 4, x, cy, 24);
  aura.addColorStop(0, 'rgba(124, 252, 231, 0.42)');
  aura.addColorStop(1, 'rgba(124, 252, 231, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  // Cloak & round spirit head (non-gendered luminous guardian)
  ctx.fillStyle = '#0f3d38';
  ctx.beginPath();
  ctx.moveTo(x, cy - 8);
  ctx.quadraticCurveTo(x + 11, cy + 4, x + 9, cy + 16);
  ctx.lineTo(x - 9, cy + 16);
  ctx.quadraticCurveTo(x - 11, cy + 4, x, cy - 8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e8fffb';
  ctx.beginPath();
  ctx.arc(x, cy - 9, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Glowing eyes
  ctx.fillStyle = '#0b2f2b';
  ctx.beginPath();
  ctx.arc(x + 2.2, cy - 9.5, 1.3, 0, Math.PI * 2);
  ctx.arc(x + 5.6, cy - 9.5, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Tiny leaf sprout / star crest
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.ellipse(x - 2, cy - 19, 3.2, 1.8, -0.45, 0, Math.PI * 2);
  ctx.fill();

  if (shieldActive) {
    ctx.strokeStyle = 'rgba(255, 225, 148, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(x, cy, 22 + Math.sin(time * 6) * 1.5, time * 1.2, time * 1.2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawWoodlandAnimal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  healed: boolean,
  time: number,
  kind: 'hedgehog' | 'fawn' | 'bunny'
) {
  ctx.save();
  const hop = healed ? Math.abs(Math.sin(time * 5.2)) * 5 : 0;
  const ay = y - hop;

  if (kind === 'hedgehog') {
    ctx.fillStyle = healed ? '#8c6244' : '#5e4638';
    ctx.beginPath();
    ctx.ellipse(x, ay, 11, 8, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(x + 11, ay + 4);
    ctx.lineTo(x - 11, ay + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e7ccb0';
    ctx.beginPath();
    ctx.ellipse(x - 5, ay + 1, 6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d130e';
    ctx.beginPath();
    ctx.arc(x - 8, ay + 0.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bunny') {
    ctx.fillStyle = healed ? '#f3ece4' : '#c6bfb7';
    ctx.beginPath();
    ctx.ellipse(x, ay, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - 2, ay - 9, 2.2, 6, -0.15, 0, Math.PI * 2);
    ctx.ellipse(x + 2.5, ay - 9, 2.2, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d1e17';
    ctx.beginPath();
    ctx.arc(x - 3, ay - 1, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Fawn silhouette
    ctx.fillStyle = healed ? '#cf9059' : '#8a6443';
    ctx.beginPath();
    ctx.ellipse(x, ay - 2, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 7, ay + 2, 2.5, 7);
    ctx.fillRect(x + 4, ay + 2, 2.5, 7);
    ctx.beginPath();
    ctx.arc(x - 9, ay - 9, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8e6cb';
    ctx.beginPath();
    ctx.arc(x + 2, ay - 3, 1.4, 0, Math.PI * 2);
    ctx.arc(x - 3, ay - 1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (healed) {
    const heartY = ay - 18 - ((time * 18) % 12);
    ctx.fillStyle = '#ff9ec7';
    ctx.font = '600 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥', x, heartY);
  }
  ctx.restore();
}

export const StoryVignetteCanvas: React.FC<StoryVignetteCanvasProps> = ({
  mode,
  chapter = 'trash',
  accentHex = '#7cfce7',
  particleHex = '#ffe598',
  backdropImg,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const elapsed = reducedMotion ? 1.8 : (now - start) / 1000;
      const groundY = h - 24;

      ctx.clearRect(0, 0, w, h);

      // Woodland gradient background
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (mode === 'victory') {
        sky.addColorStop(0, 'rgba(6, 20, 19, 0.25)');
        sky.addColorStop(0.65, 'rgba(10, 36, 31, 0.52)');
        sky.addColorStop(1, 'rgba(7, 22, 18, 0.92)');
      } else {
        sky.addColorStop(0, '#092226');
        sky.addColorStop(0.55, '#13423c');
        sky.addColorStop(1, '#081b17');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft tree silhouettes in background for demo mode
      if (mode === 'demo') {
        ctx.fillStyle = 'rgba(7, 25, 22, 0.72)';
        [24, 96, 185, 278, 360].forEach((tx, idx) => {
          const tw = 16 + (idx % 2) * 6;
          ctx.fillRect(tx, 18, tw, groundY - 14);
          ctx.beginPath();
          ctx.arc(tx + tw / 2, 24, 24 + (idx % 3) * 5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Mossy forest floor
      const turf = ctx.createLinearGradient(0, groundY, 0, h);
      turf.addColorStop(0, '#276853');
      turf.addColorStop(1, '#0b221a');
      ctx.fillStyle = turf;
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, groundY, w, 2);
      ctx.globalAlpha = 1;

      // Drifting ambient fireflies / particles
      for (let i = 0; i < 14; i++) {
        const px = ((i * 53 + elapsed * (10 + (i % 4) * 4)) % (w + 20)) - 10;
        const py = 16 + ((i * 29) % (groundY - 26)) + Math.sin(elapsed * 1.8 + i) * 6;
        ctx.fillStyle = i % 2 === 0 ? particleHex : accentHex;
        ctx.globalAlpha = 0.35 + 0.45 * Math.sin(elapsed * 2.6 + i);
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (mode === 'victory') {
        // Celebrating sanctuary tree + spirit + rescued animals
        const treeX = w - 62;
        ctx.fillStyle = '#3c2a1b';
        ctx.fillRect(treeX - 7, groundY - 56, 14, 58);
        const treeGlow = ctx.createRadialGradient(treeX, groundY - 64, 6, treeX, groundY - 64, 44);
        treeGlow.addColorStop(0, accentHex);
        treeGlow.addColorStop(0.55, 'rgba(94, 234, 212, 0.35)');
        treeGlow.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = treeGlow;
        ctx.beginPath();
        ctx.arc(treeX, groundY - 64, 44, 0, Math.PI * 2);
        ctx.fill();

        drawSpiritCharacter(ctx, w * 0.42, groundY - 16, elapsed, false, accentHex);
        drawWoodlandAnimal(ctx, w * 0.22, groundY - 5, true, elapsed, 'hedgehog');
        drawWoodlandAnimal(ctx, w * 0.62, groundY - 7, true, elapsed + 0.7, 'bunny');
        drawWoodlandAnimal(ctx, w * 0.77, groundY - 9, true, elapsed + 1.4, 'fawn');
      } else {
        const cycle = elapsed % 4.0;

        if (chapter === 'trash') {
          const spiritX = 48 + Math.min(1, cycle / 2.6) * (w - 135);
          const bottleX = w * 0.48;
          const canX = w * 0.72;
          const bottleCollected = spiritX >= bottleX - 10;
          const canCollected = spiritX >= canX - 10;

          if (!bottleCollected) {
            ctx.save();
            ctx.translate(bottleX, groundY - 6);
            ctx.rotate(-0.25);
            ctx.fillStyle = '#8ad8eb';
            ctx.fillRect(-4, -9, 8, 13);
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(-2.5, -12, 5, 3);
            ctx.restore();
          } else {
            ctx.fillStyle = '#7cfce7';
            ctx.font = '600 11px sans-serif';
            ctx.fillText('+5 Dew', bottleX - 18, groundY - 22 - ((cycle * 14) % 16));
          }

          if (!canCollected) {
            ctx.save();
            ctx.translate(canX, groundY - 5);
            ctx.rotate(0.4);
            ctx.fillStyle = '#f28482';
            ctx.fillRect(-4, -7, 8, 11);
            ctx.restore();
          } else {
            ctx.fillStyle = '#ffe194';
            ctx.font = '600 11px sans-serif';
            ctx.fillText('Clean!', canX - 16, groundY - 22 - ((cycle * 12) % 14));
          }

          drawSpiritCharacter(ctx, spiritX, groundY - 16, elapsed, false, accentHex);
        } else if (chapter === 'animals') {
          const spiritX = 48 + Math.min(1, cycle / 2.1) * (w * 0.34);
          const animalX = w * 0.58;
          const healed = cycle > 1.7;

          drawWoodlandAnimal(ctx, animalX, groundY - 5, healed, elapsed, 'hedgehog');
          drawWoodlandAnimal(ctx, animalX + 54, groundY - 7, healed, elapsed + 0.5, 'bunny');

          if (healed) {
            ctx.fillStyle = '#ffe194';
            ctx.font = '600 11px sans-serif';
            ctx.fillText('5s Safe Shield!', spiritX - 36, groundY - 42);
          }

          drawSpiritCharacter(ctx, spiritX, groundY - 16, elapsed, healed, accentHex);
        } else {
          // Pulse & Lantern + Wisp calm demo
          const spiritX = w * 0.28;
          const lanternX = w * 0.56;
          const wispX = w * 0.78;
          const pulsing = cycle > 1.1 && cycle < 2.6;
          const lanternLit = cycle > 1.5;

          // Lantern post
          ctx.fillStyle = '#5e432b';
          ctx.fillRect(lanternX - 2, groundY - 34, 4, 34);
          ctx.fillStyle = lanternLit ? '#ffe194' : '#3a4f4a';
          ctx.beginPath();
          ctx.arc(lanternX, groundY - 36, 6, 0, Math.PI * 2);
          ctx.fill();
          if (lanternLit) {
            const lGlow = ctx.createRadialGradient(lanternX, groundY - 36, 2, lanternX, groundY - 36, 26);
            lGlow.addColorStop(0, 'rgba(255, 225, 148, 0.55)');
            lGlow.addColorStop(1, 'rgba(255, 225, 148, 0)');
            ctx.fillStyle = lGlow;
            ctx.beginPath();
            ctx.arc(lanternX, groundY - 36, 26, 0, Math.PI * 2);
            ctx.fill();
          }

          // Shadow wisp calmed by pulse
          ctx.save();
          const wispY = groundY - 26 + Math.sin(elapsed * 3) * 5;
          ctx.fillStyle = lanternLit ? 'rgba(155, 179, 255, 0.5)' : '#c06cff';
          ctx.beginPath();
          ctx.arc(wispX, wispY, lanternLit ? 6 : 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (pulsing) {
            const ringR = (cycle - 1.1) * 145;
            ctx.strokeStyle = 'rgba(124, 252, 231, 0.75)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(spiritX, groundY - 18, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }

          drawSpiritCharacter(ctx, spiritX, groundY - 16, elapsed, false, accentHex);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mode, chapter, accentHex, particleHex]);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-[#c4a16a]/45 bg-[#081a17] ${className}`}>
      {backdropImg && (
        <img
          src={backdropImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
      )}
      <canvas
        ref={canvasRef}
        width={420}
        height={132}
        className="relative z-10 block h-full w-full"
        aria-hidden="true"
      />
    </div>
  );
};
