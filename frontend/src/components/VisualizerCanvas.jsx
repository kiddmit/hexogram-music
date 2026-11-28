import React, { useEffect, useRef } from 'react';

function drawSixStar(ctx, x, y, outerR, innerR, rotation, fillStyle, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 6 - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

export function VisualizerCanvas({ analyserRef, mode = 'aurora', palette, isPlaying }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Initialize starlight particles
    if (particlesRef.current.length === 0) {
      particlesRef.current = Array.from({ length: 75 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -0.25 - Math.random() * 0.65,
        size: 2.5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.02,
        colorIdx: Math.floor(Math.random() * 3),
        phase: Math.random() * Math.PI * 2,
      }));
    }

    let t = 0;
    const freqData = new Uint8Array(256);

    const render = () => {
      animId = requestAnimationFrame(render);
      t += 0.014;

      const analyser = analyserRef?.current;
      let bass = 0;
      let mid = 0;
      let treble = 0;

      let hasSignal = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        let energySum = 0;
        for (let i = 0; i < 64; i++) energySum += freqData[i];
        if (energySum > 40) {
          hasSignal = true;
          for (let i = 0; i < 16; i++) bass += freqData[i];
          for (let i = 16; i < 80; i++) mid += freqData[i];
          for (let i = 80; i < 180; i++) treble += freqData[i];
          bass = bass / (16 * 255);
          mid = mid / (64 * 255);
          treble = treble / (100 * 255);
        }
      }

      if (!hasSignal) {
        // Lively rhythmic motion when playing via YouTube Embed, or gentle breathing when paused
        const amp = isPlaying ? 2.4 : 1.0;
        const speed = isPlaying ? 2.6 : 1.1;
        bass = (0.14 + Math.abs(Math.sin(t * speed)) * 0.14) * amp;
        mid = (0.12 + Math.abs(Math.cos(t * speed * 0.85)) * 0.12) * amp;
        treble = (0.1 + Math.abs(Math.sin(t * speed * 1.4)) * 0.1) * amp;
        for (let i = 0; i < freqData.length; i++) {
          freqData[i] = Math.min(
            255,
            Math.max(
              0,
              Math.round(
                (28 + Math.sin(t * speed * 1.5 + i * 0.18) * 24 + Math.cos(t * speed - i * 0.09) * 18) *
                  amp *
                  (1 - i / freqData.length)
              )
            )
          );
        }
      }

      const [r1, g1, b1] = palette.c1;
      const [r2, g2, b2] = palette.c2;
      const [r3, g3, b3] = palette.c3;
      const colors = [
        `rgb(${r1},${g1},${b1})`,
        `rgb(${r2},${g2},${b2})`,
        `rgb(${r3},${g3},${b3})`,
      ];

      // Deep velvet base
      ctx.fillStyle = '#05060c';
      ctx.fillRect(0, 0, width, height);

      // Ambient liquid color orbs (always present for rich Liquid Glass refraction)
      const orbs = [
        {
          x: width * (0.22 + Math.sin(t * 0.45) * 0.12),
          y: height * (0.28 + Math.cos(t * 0.35) * 0.14),
          rad: Math.max(width, height) * (0.34 + bass * 0.22),
          rgb: `${r1},${g1},${b1}`,
          alpha: 0.32 + bass * 0.26,
        },
        {
          x: width * (0.76 + Math.cos(t * 0.38) * 0.13),
          y: height * (0.34 + Math.sin(t * 0.42) * 0.15),
          rad: Math.max(width, height) * (0.32 + mid * 0.2),
          rgb: `${r2},${g2},${b2}`,
          alpha: 0.28 + mid * 0.24,
        },
        {
          x: width * (0.5 + Math.sin(t * 0.3) * 0.18),
          y: height * (0.78 + Math.cos(t * 0.4) * 0.1),
          rad: Math.max(width, height) * (0.3 + treble * 0.22),
          rgb: `${r3},${g3},${b3}`,
          alpha: 0.25 + treble * 0.24,
        },
      ];

      ctx.globalCompositeOperation = 'screen';
      for (const orb of orbs) {
        const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.rad);
        grad.addColorStop(0, `rgba(${orb.rgb}, ${orb.alpha})`);
        grad.addColorStop(0.55, `rgba(${orb.rgb}, ${orb.alpha * 0.3})`);
        grad.addColorStop(1, `rgba(${orb.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      if (mode === 'aurora') {
        // Flowing audio-reactive liquid aurora ribbons
        for (let layer = 0; layer < 4; layer++) {
          ctx.beginPath();
          const baseY = height * (0.38 + layer * 0.13);
          const col = colors[layer % 3];
          ctx.moveTo(0, height);
          const points = 64;
          for (let i = 0; i <= points; i++) {
            const px = (i / points) * width;
            const bin = freqData[Math.floor((i / points) * 110)] / 255;
            const wave =
              Math.sin(i * 0.16 + t * (1.1 + layer * 0.25) + layer * 1.4) * (24 + bass * 42) +
              Math.cos(i * 0.08 - t * 0.8 + layer) * (16 + mid * 28);
            const py = baseY + wave - bin * (90 + layer * 18);
            ctx.lineTo(px, py);
          }
          ctx.lineTo(width, height);
          ctx.closePath();

          const g = ctx.createLinearGradient(0, baseY - 140, 0, height);
          g.addColorStop(0, col.replace('rgb', 'rgba').replace(')', `, ${0.22 + bass * 0.18})`));
          g.addColorStop(1, 'rgba(5, 6, 12, 0)');
          ctx.fillStyle = g;
          ctx.fill();
        }
      } else if (mode === 'ring') {
        // Hexogram Star-Pulse Circular Spectrum
        const cx = width * 0.5;
        const cy = height * 0.48;
        const baseR = Math.min(width, height) * (0.17 + bass * 0.055);
        const bars = 96;

        for (let i = 0; i < bars; i++) {
          const angle = (i / bars) * Math.PI * 2 - Math.PI / 2 + t * 0.15;
          const val = freqData[Math.floor((i / bars) * 140)] / 255;
          const barLen = 14 + val * Math.min(width, height) * 0.22;
          const x1 = cx + Math.cos(angle) * baseR;
          const y1 = cy + Math.sin(angle) * baseR;
          const x2 = cx + Math.cos(angle) * (baseR + barLen);
          const y2 = cy + Math.sin(angle) * (baseR + barLen);

          const col = colors[i % 3];
          ctx.strokeStyle = col.replace('rgb', 'rgba').replace(')', `, ${0.38 + val * 0.6})`);
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        // Glowing 6-pointed star emblem pulsing in the center
        drawSixStar(
          ctx,
          cx,
          cy,
          baseR * (0.72 + bass * 0.28),
          baseR * (0.22 + bass * 0.08),
          t * 0.25,
          `rgba(${r1},${g1},${b1},0.35)`,
          0.9
        );
        drawSixStar(
          ctx,
          cx,
          cy,
          baseR * (0.42 + bass * 0.18),
          baseR * 0.13,
          t * 0.25,
          '#ffffff',
          0.65
        );
      } else if (mode === 'bars') {
        // Mirrored crystalline liquid bars
        const count = 72;
        const gap = 6;
        const totalW = width * 0.88;
        const barW = Math.max(4, totalW / count - gap);
        const startX = (width - totalW) / 2;
        const centerY = height * 0.56;

        for (let i = 0; i < count; i++) {
          const idx = Math.floor(Math.abs(i - count / 2) / (count / 2) * 110);
          const val = freqData[idx] / 255;
          const barH = 10 + val * height * 0.34;
          const x = startX + i * (barW + gap);
          const grad = ctx.createLinearGradient(x, centerY - barH, x, centerY + barH * 0.55);
          grad.addColorStop(0, `rgba(${r1},${g1},${b1},0.85)`);
          grad.addColorStop(0.5, `rgba(${r2},${g2},${b2},0.55)`);
          grad.addColorStop(1, `rgba(${r3},${g3},${b3},0.12)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, centerY - barH, barW, barH * 1.45, 99);
          ctx.fill();
        }
      } else if (mode === 'particles') {
        // 6-Pointed Starfield reacting to bass & treble
        const boost = 1 + bass * 6.5;
        for (const p of particlesRef.current) {
          p.x += p.vx * boost;
          p.y += p.vy * boost;
          p.rot += p.vrot * (1 + mid * 4);
          if (p.y < -30) {
            p.y = height + 30;
            p.x = Math.random() * width;
          }
          if (p.x < -30) p.x = width + 30;
          if (p.x > width + 30) p.x = -30;

          const twinkle = 0.45 + 0.55 * Math.sin(t * 3 + p.phase);
          const outerR = p.size * (1 + bass * 1.4) * twinkle;
          drawSixStar(
            ctx,
            p.x,
            p.y,
            outerR,
            outerR * 0.28,
            p.rot,
            colors[p.colorIdx],
            0.35 + twinkle * 0.55
          );
        }
      }

      ctx.globalCompositeOperation = 'source-over';
    };

    render();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [analyserRef, mode, palette, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
      aria-hidden="true"
    />
  );
}
