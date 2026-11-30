"use client";

import { useEffect, useRef, type RefObject } from "react";

export type VoiceMode = "idle" | "listening" | "thinking" | "speaking";

const COLORS = [
  [79, 140, 255], // blue
  [168, 85, 247], // violet
  [236, 72, 153], // pink
  [34, 211, 238], // cyan
];

/**
 * Siri-style layered sine waves drawn on a canvas. Amplitude follows the
 * live mic level while listening, pulses while thinking, and "talks" while
 * the answer is being read aloud.
 */
export default function VoiceWave({
  mode,
  levelRef,
  className = "",
}: {
  mode: VoiceMode;
  levelRef?: RefObject<number>;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;
    let amp = 0.1; // eased amplitude
    const curves = COLORS.map((c, i) => ({
      color: c,
      phase: i * 1.7,
      speed: 0.035 + i * 0.012,
      freq: 1.4 + i * 0.45,
      weight: 1 - i * 0.12,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, width * dpr);
      canvas.height = Math.max(1, height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      const m = modeRef.current;
      const level = levelRef?.current ?? 0;
      t += 1;

      let target: number;
      if (m === "listening") target = 0.12 + level * 1.4;
      else if (m === "thinking") target = 0.32 + Math.sin(t * 0.06) * 0.14;
      else if (m === "speaking") target = 0.38 + Math.abs(Math.sin(t * 0.13)) * 0.35 * Math.abs(Math.sin(t * 0.031));
      else target = 0.06;
      amp += (Math.min(target, 1) - amp) * 0.12;

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const mid = h / 2;

      for (const c of curves) {
        c.phase += reduced ? c.speed * 0.2 : c.speed * (m === "thinking" ? 1.8 : 1);
        const [r, g, b] = c.color;
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
        grad.addColorStop(0.5, `rgba(${r},${g},${b},0.55)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

        ctx.beginPath();
        ctx.moveTo(0, mid);
        for (let px = 0; px <= w; px += 2) {
          const x = (px / w) * 4 - 2; // -2..2
          const att = Math.pow(4 / (4 + Math.pow(x, 4)), 4); // Siri attenuation
          const y = mid + Math.sin(x * c.freq * 2 + c.phase) * att * amp * c.weight * (h * 0.46);
          ctx.lineTo(px, y);
        }
        ctx.lineTo(w, mid);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // thin bright centre line
      ctx.globalCompositeOperation = "source-over";
      const line = ctx.createLinearGradient(0, 0, w, 0);
      line.addColorStop(0, "rgba(255,255,255,0)");
      line.addColorStop(0.5, "rgba(255,255,255,0.5)");
      line.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = line;
      ctx.fillRect(0, mid - 0.5, w, 1);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [levelRef]);

  return <canvas ref={canvasRef} className={`block h-full w-full ${className}`} aria-hidden />;
}
