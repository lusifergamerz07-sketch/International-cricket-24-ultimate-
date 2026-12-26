import React, { useRef, useState } from 'react';
import type { DeliveryType, Footwork, ShotType } from '../game/types';

interface BattingControlsProps {
  angleDeg: number;
  onAngleChange: (deg: number) => void;
  shotType: ShotType;
  onShotTypeChange: (t: ShotType) => void;
  footwork: Footwork;
  onFootworkChange: (f: Footwork) => void;
  timingProgress: number; // 0..1 moving needle while ball approaches
  canSwing: boolean;
  onSwing: (typeOverride?: ShotType) => void;
  awaitingDelivery: boolean;
  onReadyBowl: () => void;
}

const ZONE_LABELS: Array<{ label: string; deg: number }> = [
  { label: 'STRAIGHT', deg: 0 },
  { label: 'COVER', deg: 55 },
  { label: 'POINT', deg: 100 },
  { label: 'THIRD MAN', deg: 145 },
  { label: 'FINE LEG', deg: -145 },
  { label: 'SQUARE', deg: -100 },
  { label: 'MID-WICKET', deg: -55 },
];

function nearestZone(deg: number): string {
  let best = ZONE_LABELS[0];
  let bestDiff = 999;
  for (const z of ZONE_LABELS) {
    let diff = Math.abs(deg - z.deg);
    if (diff > 180) diff = 360 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = z;
    }
  }
  return best.label;
}

export function BattingControls({
  angleDeg,
  onAngleChange,
  shotType,
  onShotTypeChange,
  footwork,
  onFootworkChange,
  timingProgress,
  canSwing,
  onSwing,
  awaitingDelivery,
  onReadyBowl,
}: BattingControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // 0 deg = straight up (-dy), +90 = right (off side), -90 = left (leg side)
    const rad = Math.atan2(dx, -dy);
    const deg = Math.round((rad * 180) / Math.PI);
    onAngleChange(deg);
  };

  const knobRad = (angleDeg * Math.PI) / 180;
  const knobX = Math.sin(knobRad) * 38;
  const knobY = -Math.cos(knobRad) * 38;

  const shotButtons: Array<{ id: ShotType; label: string; hint: string; activeCls: string }> = [
    { id: 'DRIVE', label: 'DRIVE', hint: 'Crisp ground stroke', activeCls: 'bg-emerald-600 text-white border-emerald-400' },
    { id: 'LOFT', label: 'LOFT', hint: 'Aerial power hit', activeCls: 'bg-amber-500 text-slate-950 border-amber-300' },
    { id: 'PUSH', label: 'PUSH', hint: 'Soft hands gap 1s/2s', activeCls: 'bg-sky-500 text-slate-950 border-sky-300' },
    { id: 'DEFEND', label: 'DEFEND', hint: 'Solid Test block', activeCls: 'bg-slate-200 text-slate-950 border-white' },
  ];

  const sweetCenter = 0.68;
  const needlePct = Math.max(0, Math.min(100, timingProgress * 100));

  return (
    <div className="pointer-events-auto flex flex-col md:flex-row items-end md:items-center justify-between gap-4 w-full px-4 md:px-6">
      {/* Left: 360-Degree Shot Direction Joystick */}
      <div className="flex items-center gap-3">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            setDragging(true);
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          className="relative w-28 h-28 rounded-full border-2 border-white/25 bg-[#091220]/90 shadow-xl select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center"
        >
          {/* Field wagon rings */}
          <div className="absolute inset-2.5 rounded-full border border-dashed border-emerald-400/35" />
          <div className="absolute inset-7 rounded-full border border-white/10" />
          <div className="absolute top-1.5 text-[9px] font-bold tracking-wider text-white/60">STR</div>
          <div className="absolute bottom-1.5 text-[9px] font-bold tracking-wider text-white/50">BK</div>
          <div className="absolute left-1.5 text-[9px] font-bold tracking-wider text-white/60">LEG</div>
          <div className="absolute right-1.5 text-[9px] font-bold tracking-wider text-white/60">OFF</div>

          {/* Direction line */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 112 112">
            <line
              x1="56"
              y1="56"
              x2={56 + knobX}
              y2={56 + knobY}
              stroke="#10b981"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>

          {/* Draggable stick knob */}
          <div
            style={{ transform: `translate(${knobX}px, ${knobY}px)` }}
            className="w-9 h-9 rounded-full bg-emerald-500 border-2 border-white shadow-lg flex items-center justify-center pointer-events-none"
          >
            <div className="w-2.5 h-2.5 rounded-full bg-white" />
          </div>
        </div>

        <div className="hidden sm:flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold tracking-wider text-amber-300 uppercase">
            {nearestZone(angleDeg)}
          </div>
          <div className="flex items-center gap-1 bg-[#091220]/90 p-1 rounded-lg border border-white/15">
            {(['FRONT', 'BACK'] as Footwork[]).map((f) => (
              <button
                key={f}
                onClick={() => onFootworkChange(f)}
                className={`px-2.5 py-1.5 rounded text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  footwork === f
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Timing Sweet-Spot Meter */}
      <div className="flex flex-col items-center gap-1.5 w-full max-w-xs">
        {canSwing ? (
          <>
            <div className="flex items-center justify-between w-full text-[10px] font-semibold tracking-wider text-slate-200 px-1">
              <span>EARLY</span>
              <span className="text-emerald-300">SWEET SPOT</span>
              <span>LATE</span>
            </div>
            <div className="relative h-4 w-full rounded-full bg-[#091220]/95 border border-white/25 overflow-hidden">
              <div className="absolute inset-y-0 left-[46%] w-[36%] bg-amber-500/35" />
              <div
                className="absolute inset-y-0 bg-emerald-400/75"
                style={{ left: `${(sweetCenter - 0.1) * 100}%`, width: '20%' }}
              />
              <div
                className="absolute inset-y-0 w-1.5 bg-white shadow-[0_0_8px_#fff]"
                style={{ left: `calc(${needlePct}% - 3px)` }}
              />
            </div>
          </>
        ) : awaitingDelivery ? (
          <button
            onClick={onReadyBowl}
            className="px-7 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xl tracking-wide shadow-lg transition-transform active:scale-95 whitespace-nowrap shrink-0"
          >
            FACE NEXT BALL
          </button>
        ) : (
          <div className="text-xs font-medium text-slate-200 bg-[#091220]/85 px-3 py-1 rounded border border-white/10">
            Bowler running in...
          </div>
        )}
      </div>

      {/* Right: Dedicated Separate Shot Buttons (DRIVE, LOFT, PUSH, DEFEND) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {shotButtons.map((btn) => {
          const isSelected = shotType === btn.id;
          return (
            <button
              key={btn.id}
              onClick={() => {
                onShotTypeChange(btn.id);
                if (canSwing) onSwing(btn.id);
              }}
              className={`min-w-[84px] min-h-[48px] px-3 py-2 rounded-lg border font-display font-bold tracking-wider text-base transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                isSelected
                  ? btn.activeCls
                  : 'bg-[#0b1525]/92 text-slate-100 border-white/20 hover:border-white/50'
              }`}
              title={btn.hint}
            >
              {btn.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface BowlingControlsProps {
  deliveryType: DeliveryType;
  onDeliveryTypeChange: (t: DeliveryType) => void;
  line: number;
  length: number;
  onTargetChange: (line: number, length: number) => void;
  canBowl: boolean;
  onBowl: () => void;
}

const DELIVERIES: DeliveryType[] = [
  'Good Length',
  'Yorker',
  'Bouncer',
  'Outswinger',
  'Inswinger',
  'Off-Spin',
  'Leg-Spin',
  'Googly',
  'Slower Ball',
];

export function BowlingControls({
  deliveryType,
  onDeliveryTypeChange,
  line,
  length,
  onTargetChange,
  canBowl,
  onBowl,
}: BowlingControlsProps) {
  const pitchRef = useRef<HTMLDivElement | null>(null);

  const handlePitchPick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = pitchRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - (e.clientY - rect.top) / rect.height; // 0 = full/bottom near batter, 1 = short/top
    onTargetChange(Math.max(-1, Math.min(1, nx)), Math.max(0, Math.min(1, ny)));
  };

  return (
    <div className="pointer-events-auto flex flex-col md:flex-row items-center justify-between gap-4 w-full px-4 md:px-6">
      {/* Interactive Pitch Line & Length Pad */}
      <div className="flex items-center gap-3">
        <div
          ref={pitchRef}
          onClick={handlePitchPick}
          className="relative w-28 h-28 rounded-lg border-2 border-amber-300/60 bg-[#b89f6d]/90 cursor-crosshair overflow-hidden shadow-lg"
        >
          <div className="absolute inset-x-0 top-1/4 border-t border-dashed border-white/40" />
          <div className="absolute inset-x-0 top-2/4 border-t border-dashed border-white/40" />
          <div className="absolute inset-x-0 top-3/4 border-t border-white/75" />
          <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/30" />
          <div className="absolute bottom-0.5 inset-x-0 text-center text-[9px] font-bold text-slate-900">YORKER</div>
          <div className="absolute top-0.5 inset-x-0 text-center text-[9px] font-bold text-slate-900">SHORT</div>
          <div
            style={{
              left: `${((line + 1) / 2) * 100}%`,
              top: `${(1 - length) * 100}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-red-600 bg-amber-300/90 shadow"
          />
        </div>
        <div className="text-xs text-slate-200 hidden sm:block">
          <div className="font-semibold text-amber-300">Pitch Marker</div>
          <div className="text-slate-400">Click pitch to aim line &amp; length</div>
        </div>
      </div>

      {/* Delivery variations */}
      <div className="flex flex-wrap justify-center gap-1.5 max-w-xl">
        {DELIVERIES.map((d) => (
          <button
            key={d}
            onClick={() => onDeliveryTypeChange(d)}
            className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              deliveryType === d
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-[#0b1525]/92 text-slate-200 border-white/15 hover:border-white/40'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      <button
        disabled={!canBowl}
        onClick={onBowl}
        className="px-7 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-extrabold text-xl tracking-wide shadow-lg transition-transform active:scale-95 whitespace-nowrap shrink-0"
      >
        BOWL
      </button>
    </div>
  );
}
