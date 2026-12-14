"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#FACC15", "#EF4444", "#22C55E", "#3B82F6", "#F97316", "#E879F9", "#FFFFFF"];

export default function ConfettiOverlay({ triggerKey = 0, intensity = "big" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!triggerKey) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = intensity === "big" ? 95 : 38;
    const duration = intensity === "big" ? 3600 : 1700;
    const startTime = performance.now();

    const particles = Array.from({ length: count }, () => ({
      x: width * (0.15 + Math.random() * 0.7),
      y: intensity === "big" ? -20 - Math.random() * 140 : height * 0.38,
      vx: (Math.random() - 0.5) * (intensity === "big" ? 7 : 10),
      vy: intensity === "big" ? 2.5 + Math.random() * 4.5 : -6 - Math.random() * 6,
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      shape: Math.random() > 0.35 ? "rect" : "circle",
    }));

    let rafId = 0;
    const render = (now) => {
      const elapsed = now - startTime;
      if (elapsed > duration) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      ctx.clearRect(0, 0, width, height);
      const fade = elapsed > duration * 0.7 ? 1 - (elapsed - duration * 0.7) / (duration * 0.3) : 1;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.vx *= 0.992;
        p.rot += p.vrot;

        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "rect") {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [triggerKey, intensity]);

  if (!triggerKey) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[60] w-full h-full"
      aria-hidden="true"
    />
  );
}
