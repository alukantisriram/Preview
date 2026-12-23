import { useEffect, useRef } from 'react';

// 8x8 ordered-dither (Bayer) thresholds, 0..63.
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
];

const CELL = 3; // CSS px per dither cell
const LIT = 0xffcdcdcd; // ABGR (little-endian ImageData): opaque #cdcdcd
const FRAME_MS = 1000 / 24;

/** Orb placement as fractions of the container: centre (x, y) and radius r of min(width, 1.6 × height). */
export interface OrbPlacement {
  x: number;
  y: number;
  r: number;
}

interface DitherOrbProps {
  placement: OrbPlacement;
  /** Used below 768px wide. */
  mobilePlacement?: OrbPlacement;
  className?: string;
}

/**
 * A 1-bit dithered sphere with a soft halo, lit from the right. The light slowly sways;
 * drawing pauses while offscreen and is static under prefers-reduced-motion.
 * Rendered at one canvas pixel per dither cell and upscaled with `image-rendering: pixelated`.
 */
export function DitherOrb({ placement, mobilePlacement, className }: DitherOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { x, y, r } = placement;
  const mx = mobilePlacement?.x ?? x;
  const my = mobilePlacement?.y ?? y;
  const mr = mobilePlacement?.r ?? r;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !container || !ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cols = 0;
    let rows = 0;
    let image: ImageData | null = null;
    let pixels: Uint32Array | null = null;
    // Per-cell geometry, recomputed only on resize: surface normal inside the sphere, halo outside.
    let nx = new Float32Array(0);
    let ny = new Float32Array(0);
    let nz = new Float32Array(0);
    let halo = new Float32Array(0);
    let frame = 0;
    let last = 0;
    let visible = true;

    const layout = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      cols = Math.max(1, Math.ceil(width / CELL));
      rows = Math.max(1, Math.ceil(height / CELL));
      canvas.width = cols;
      canvas.height = rows;
      canvas.style.width = `${cols * CELL}px`;
      canvas.style.height = `${rows * CELL}px`;
      image = ctx.createImageData(cols, rows);
      pixels = new Uint32Array(image.data.buffer);

      const mobile = width < 768;
      const p = mobile ? { x: mx, y: my, r: mr } : { x, y, r };
      const cx = p.x * width;
      const cy = p.y * height;
      const radius = Math.max(1, p.r * Math.min(width, height * 1.6));

      const count = cols * rows;
      nx = new Float32Array(count);
      ny = new Float32Array(count);
      nz = new Float32Array(count);
      halo = new Float32Array(count);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const dx = ((col + 0.5) * CELL - cx) / radius;
          const dy = ((row + 0.5) * CELL - cy) / radius;
          const d2 = dx * dx + dy * dy;
          if (d2 <= 1) {
            nx[i] = dx;
            ny[i] = dy;
            nz[i] = Math.sqrt(1 - d2);
          } else {
            halo[i] = 0.16 * Math.exp(-(Math.sqrt(d2) - 1) * 9);
          }
        }
      }
    };

    const draw = (time: number) => {
      if (!image || !pixels) return;
      // Light swings gently around "from the upper right".
      const sway = reduceMotion ? 0 : Math.sin(time / 4200) * 0.35;
      let lx = Math.cos(sway) * 0.6;
      let ly = -0.55 + Math.sin(sway) * 0.25;
      let lz = 0.58;
      const len = Math.hypot(lx, ly, lz);
      lx /= len;
      ly /= len;
      lz /= len;

      for (let row = 0; row < rows; row++) {
        const bayerRow = (row & 7) * 8;
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          let v: number;
          if (nz[i] > 0) {
            const lambert = Math.max(0, nx[i] * lx + ny[i] * ly + nz[i] * lz);
            v = lambert * lambert * 0.95 + 0.02;
          } else {
            v = halo[i];
          }
          pixels[i] = v * 64 > BAYER[bayerRow + (col & 7)] + 0.5 ? LIT : 0;
        }
      }
      ctx.putImageData(image, 0, 0);
    };

    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (!visible || time - last < FRAME_MS) return;
      last = time;
      draw(time);
    };

    layout();
    draw(performance.now());

    const resizeObserver = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    intersectionObserver.observe(container);

    if (!reduceMotion) frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, [x, y, r, mx, my, mr]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{ position: 'absolute', left: 0, top: 0, imageRendering: 'pixelated', pointerEvents: 'none' }}
    />
  );
}
