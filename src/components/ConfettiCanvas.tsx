import React, { useEffect, useRef } from 'react';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  shape: 'rect' | 'circle';
  alpha: number;
}

interface ConfettiCanvasProps {
  /** Incrementar este contador dispara una nueva ráfaga de confeti desde abajo */
  burstTrigger: number;
  /** Cantidad de partículas por ráfaga */
  particleCount?: number;
}

const CONFETTI_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
  '#84cc16',
];

export const ConfettiCanvas: React.FC<ConfettiCanvasProps> = ({
  burstTrigger,
  particleCount = 90,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (burstTrigger <= 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const { w, h } = syncSize();

    // Lanzar partículas desde la parte baja de la pantalla hacia arriba
    for (let i = 0; i < particleCount; i++) {
      const originX = w * (0.1 + Math.random() * 0.8);
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.1; // Hacia arriba en abanico
      const speed = 11 + Math.random() * 12;

      particlesRef.current.push({
        x: originX,
        y: h + 8 + Math.random() * 20,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - Math.random() * 4,
        size: 6 + Math.random() * 6,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.25,
        tiltAngle: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        shape: i % 4 === 0 ? 'circle' : 'rect',
        alpha: 1,
      });
    }

    if (rafRef.current !== null) return;

    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 16.667, 2.5);
      lastTime = now;

      const { w: curW, h: curH } = syncSize();
      ctx.clearRect(0, 0, curW, curH);

      const alive: ConfettiParticle[] = [];

      for (const p of particlesRef.current) {
        p.vx *= Math.pow(0.985, dt);
        p.vy += 0.36 * dt; // gravedad
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.rotationSpeed * dt;
        p.tiltAngle += p.tiltSpeed * dt;

        if (p.vy > 0 && p.y > curH * 0.75) {
          p.alpha = Math.max(0, p.alpha - 0.02 * dt);
        }

        if (p.y <= curH + 40 && p.alpha > 0.02) {
          alive.push(p);

          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.scale(1, Math.cos(p.tiltAngle));
          ctx.fillStyle = p.color;

          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
          }
          ctx.restore();
        }
      }

      particlesRef.current = alive;

      if (alive.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, curW, curH);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [burstTrigger, particleCount]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
        zIndex: 9999,
      }}
    />
  );
};
