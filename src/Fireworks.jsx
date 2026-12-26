import React, { useEffect, useRef } from "react";

const COLORS = ["#c9a84c", "#ffe39a", "#fff9e9", "#8fb6ff", "#e9a7c4"];

// Decorative fireworks drawn over the parent section; taps on it add a burst.
export function Fireworks() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas.parentElement;
    const ctx = canvas.getContext("2d");
    if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    let width = 0;
    let height = 0;
    let frame = 0;
    let nextBurst = 0;
    let particles = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = host.clientWidth;
      height = host.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const burst = (x, y) => {
      const count = width < 640 ? 36 : 65;
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.15;
        const speed = 1.2 + Math.random() * (width < 640 ? 2.8 : 4.3);
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, decay: 0.012 + Math.random() * 0.015, color });
      }
    };

    const loop = (time) => {
      if (time >= nextBurst) {
        // Bursts stay near the edges and top so the headline remains readable.
        const side = Math.random() < 0.5 ? 0.06 : 0.72;
        burst(width * (side + Math.random() * 0.22), height * (0.1 + Math.random() * 0.45));
        nextBurst = time + 1100;
      }
      // Fades earlier frames without painting over the section's own background.
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.2;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      particles = particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.vx *= 0.99;
        p.life -= p.decay;
        if (p.life <= 0) return false;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });
      frame = requestAnimationFrame(loop);
    };

    const onPointerDown = (event) => {
      if (event.target.closest("a, button")) return;
      const box = canvas.getBoundingClientRect();
      burst(event.clientX - box.left, event.clientY - box.top);
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(host);
    const viewObserver = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(loop);
    });
    viewObserver.observe(host);
    host.addEventListener("pointerdown", onPointerDown);

    return () => {
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      host.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  return <canvas ref={ref} className="fireworks-canvas" aria-hidden="true" />;
}
