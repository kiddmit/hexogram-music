import { api } from '../api';

export const DEFAULT_PALETTE = {
  c1: [236, 72, 153],  // Oshi no Ko star pink/magenta
  c2: [139, 92, 246],  // Luminous violet
  c3: [6, 182, 212],   // Electric cyan
};

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return [h, s, l];
}

function boostColor([r, g, b]) {
  // Ensure vibrant, luminous colors suitable for dark Liquid Glass
  const [h, s, l] = rgbToHsl(r, g, b);
  const newS = Math.min(1, Math.max(0.55, s * 1.25));
  const newL = Math.min(0.68, Math.max(0.42, l));
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = newL < 0.5 ? newL * (1 + newS) : newL + newS - newL * newS;
  const p = 2 * newL - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function applyPaletteToCSS(palette) {
  const root = document.documentElement;
  const toHex = ([r, g, b]) =>
    `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  root.style.setProperty('--accent-1', toHex(palette.c1));
  root.style.setProperty('--accent-2', toHex(palette.c2));
  root.style.setProperty('--accent-3', toHex(palette.c3));
  root.style.setProperty('--accent-1-rgb', palette.c1.join(', '));
  root.style.setProperty('--accent-2-rgb', palette.c2.join(', '));
  root.style.setProperty('--accent-3-rgb', palette.c3.join(', '));
}

export function extractPaletteFromImage(thumbnailUrl) {
  return new Promise((resolve) => {
    if (!thumbnailUrl) {
      resolve(DEFAULT_PALETTE);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 36;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map();
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 180) continue;
          const [, s, l] = rgbToHsl(r, g, b);
          if (l < 0.08 || l > 0.92) continue;
          const qr = Math.round(r / 32) * 32;
          const qg = Math.round(g / 32) * 32;
          const qb = Math.round(b / 32) * 32;
          const key = `${qr},${qg},${qb}`;
          const weight = 1 + s * 4;
          const prev = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 };
          prev.r += r * weight;
          prev.g += g * weight;
          prev.b += b * weight;
          prev.w += weight;
          buckets.set(key, prev);
        }

        const sorted = [...buckets.values()]
          .sort((a, b) => b.w - a.w)
          .map((b) => [Math.round(b.r / b.w), Math.round(b.g / b.w), Math.round(b.b / b.w)]);

        if (sorted.length === 0) {
          resolve(DEFAULT_PALETTE);
          return;
        }

        const chosen = [boostColor(sorted[0])];
        for (const col of sorted.slice(1)) {
          const dist = chosen.every(
            (c) => Math.hypot(c[0] - col[0], c[1] - col[1], c[2] - col[2]) > 85
          );
          if (dist) chosen.push(boostColor(col));
          if (chosen.length === 3) break;
        }

        while (chosen.length < 3) {
          const fallback = chosen.length === 1 ? DEFAULT_PALETTE.c2 : DEFAULT_PALETTE.c3;
          chosen.push(fallback);
        }

        resolve({ c1: chosen[0], c2: chosen[1], c3: chosen[2] });
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = api.thumbnailUrl(thumbnailUrl);
  });
}
