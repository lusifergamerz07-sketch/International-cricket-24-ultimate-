import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Radio } from 'lucide-react';
import type { DRSReviewData } from '../game/types';
import { audioEngine } from '../game/audio';

interface DRSModalProps {
  mode: 'prompt' | 'reviewing';
  drsData: DRSReviewData;
  reviewsLeft: number;
  countdown: number;
  onAcceptReview: () => void;
  onDeclineReview: () => void;
  onComplete: (finalDecision: 'OUT' | 'NOT_OUT') => void;
}

export function DRSModal({
  mode,
  drsData,
  reviewsLeft,
  countdown,
  onAcceptReview,
  onDeclineReview,
  onComplete,
}: DRSModalProps) {
  const [step, setStep] = useState<'ultraedge' | 'tracking' | 'verdict'>('ultraedge');
  const waveRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (mode !== 'reviewing') return;
    setStep('ultraedge');
    audioEngine.playDRSTone('appeal');

    const t1 = setTimeout(() => {
      if (drsData.ultraEdgeSpike) audioEngine.playDRSTone('spike');
    }, 850);
    const t2 = setTimeout(() => {
      setStep('tracking');
    }, 2200);
    const t3 = setTimeout(() => {
      setStep('verdict');
      audioEngine.playDRSTone(drsData.finalDecision === 'OUT' ? 'out' : 'not_out');
    }, 4500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [mode, drsData]);

  // Animated UltraEdge waveform
  useEffect(() => {
    if (mode !== 'reviewing') return;
    const canvas = waveRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    const draw = () => {
      t += 1;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#050b14';
      ctx.fillRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(56,189,248,0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Waveform line
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const distSpike = Math.abs(x - w * 0.52);
        const showSpike = drsData.ultraEdgeSpike && t > 28 && distSpike < 24;
        const amp = showSpike ? (1 - distSpike / 24) * 34 : 2.5;
        const y = h / 2 + Math.sin(x * 0.45 + t * 0.35) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Vertical marker at ball passing bat
      ctx.strokeStyle = 'rgba(245,158,11,0.55)';
      ctx.beginPath();
      ctx.moveTo(w * 0.52, 0);
      ctx.lineTo(w * 0.52, h);
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [mode, drsData.ultraEdgeSpike]);

  const badgeClass = (v: string) => {
    if (v === 'HITTING' || v === 'IN_LINE') return 'bg-red-600 text-white';
    if (v === 'UMPIRES_CALL') return 'bg-amber-500 text-slate-950';
    return 'bg-emerald-600 text-white';
  };

  if (mode === 'prompt') {
    return (
      <div className="fixed inset-x-0 bottom-28 z-40 flex justify-center px-4">
        <div className="animate-drs-frame w-full max-w-md rounded-xl bg-[#07101f]/96 border-2 border-amber-400 p-5 shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-amber-300 font-display font-bold text-xl tracking-wide">
              <ShieldCheck className="w-5 h-5" />
              <span>DRS REVIEW OPTION</span>
            </div>
            <span className="font-mono-num text-lg font-bold text-white">{countdown}s</span>
          </div>
          <p className="text-sm text-slate-200 mb-4">
            Umpire gave <span className="font-bold text-white">{drsData.onFieldDecision.replace('_', ' ')}</span> for{' '}
            <span className="font-semibold text-amber-300">{drsData.appealType.replace('_', ' ')}</span>. Challenge with Third Umpire Hawk-Eye? ({reviewsLeft} reviews remaining)
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={onAcceptReview}
              disabled={reviewsLeft <= 0}
              className="flex-1 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-extrabold text-lg tracking-wide transition-colors"
            >
              TAKE REVIEW
            </button>
            <button
              onClick={onDeclineReview}
              className="flex-1 py-2.5 rounded-lg border border-white/25 hover:border-white/60 text-slate-200 font-display font-bold text-lg tracking-wide transition-colors"
            >
              ACCEPT
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-4 z-40 flex flex-col items-center px-4">
      <div className="w-full max-w-2xl rounded-xl bg-[#060d19]/96 border-2 border-amber-400/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-2.5 bg-[#0b1526] border-b border-white/10">
          <div className="flex items-center gap-2 font-display font-bold text-lg tracking-wider text-amber-300">
            <Radio className="w-4 h-4" />
            <span>THIRD UMPIRE · HAWK-EYE &amp; ULTRAEDGE</span>
          </div>
          <span className="text-xs font-mono-num text-slate-300">
            ON-FIELD: {drsData.onFieldDecision.replace('_', ' ')}
          </span>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          {/* UltraEdge Snicko Waveform */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1.5">
              <span>ULTRAEDGE (SNICKO)</span>
              <span className={drsData.ultraEdgeSpike ? 'text-red-400' : 'text-emerald-400'}>
                {drsData.ultraEdgeSpike ? 'SPIKE DETECTED' : 'NO SPIKE'}
              </span>
            </div>
            <canvas ref={waveRef} width={320} height={88} className="w-full rounded border border-white/15 bg-[#050b14]" />
          </div>

          {/* Ball Tracking Verdict Tiles */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-3 py-2 rounded bg-[#0c182c] border border-white/10">
              <span className="text-xs font-semibold text-slate-300">PITCHING</span>
              <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${step === 'ultraedge' ? 'bg-slate-700 text-slate-400' : badgeClass(drsData.pitching)}`}>
                {step === 'ultraedge' ? 'CHECKING...' : drsData.pitching.replace('_', ' ')}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded bg-[#0c182c] border border-white/10">
              <span className="text-xs font-semibold text-slate-300">IMPACT</span>
              <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${step === 'ultraedge' ? 'bg-slate-700 text-slate-400' : badgeClass(drsData.impact)}`}>
                {step === 'ultraedge' ? 'CHECKING...' : drsData.impact.replace('_', ' ')}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded bg-[#0c182c] border border-white/10">
              <span className="text-xs font-semibold text-slate-300">WICKETS</span>
              <span className={`px-2.5 py-0.5 rounded text-xs font-bold ${step === 'ultraedge' ? 'bg-slate-700 text-slate-400' : badgeClass(drsData.wickets)}`}>
                {step === 'ultraedge' ? 'PROJECTING...' : drsData.wickets.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>

        {step === 'verdict' && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 bg-[#0c182c] border-t border-white/10">
            <div className="flex items-center gap-3">
              <span
                className={`px-4 py-1.5 rounded font-display font-extrabold text-2xl tracking-wider ${
                  drsData.finalDecision === 'OUT' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
                }`}
              >
                {drsData.finalDecision.replace('_', ' ')}
              </span>
              <span className="text-xs text-slate-300">
                {drsData.finalDecision !== drsData.onFieldDecision ? 'Decision OVERTURNED' : 'On-field decision UPHELD'}
              </span>
            </div>
            <button
              onClick={() => onComplete(drsData.finalDecision)}
              className="px-6 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-lg tracking-wide whitespace-nowrap shrink-0"
            >
              CONTINUE MATCH
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
