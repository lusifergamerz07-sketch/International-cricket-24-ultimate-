import React, { useState } from 'react';
import { Volume2, VolumeX, BarChart3, Video, X, Home } from 'lucide-react';
import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  CommentaryLang,
  FallOfWicket,
  MatchFormat,
  Team,
  WagonWheelShot,
} from '../game/types';
import { COMMENTARY_PACKS } from '../game/audio';
import type { CameraPreset } from '../engine/StadiumScene';

interface BroadcastHUDProps {
  format: MatchFormat;
  innings: number;
  dayNumber?: number;
  sessionLabel?: string;
  battingTeam: Team;
  bowlingTeam: Team;
  runs: number;
  wickets: number;
  balls: number;
  oversLimit: number;
  target: number | null;
  striker: BatterStats;
  nonStriker: BatterStats;
  currentBowler: BowlerStats;
  recentBalls: BallRecord[];
  commentary: string;
  commentaryLang: CommentaryLang;
  onLangChange: (lang: CommentaryLang) => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  cameraPreset: CameraPreset;
  onCycleCamera: () => void;
  reviewsLeft: number;
  battingCard: BatterStats[];
  bowlingCard: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  wagonWheel: WagonWheelShot[];
  overTotals: number[];
  onExit: () => void;
  isNets?: boolean;
  netsLastFeedback?: { timing: string; speed: number; distance: number } | null;
}

function formatOvers(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function runRate(runs: number, balls: number): string {
  if (balls === 0) return '0.00';
  return ((runs / balls) * 6).toFixed(2);
}

export function BroadcastHUD({
  format,
  innings,
  dayNumber = 1,
  sessionLabel = 'Session 1',
  battingTeam,
  bowlingTeam,
  runs,
  wickets,
  balls,
  oversLimit,
  target,
  striker,
  nonStriker,
  currentBowler,
  recentBalls,
  commentary,
  commentaryLang,
  onLangChange,
  voiceEnabled,
  onToggleVoice,
  cameraPreset,
  onCycleCamera,
  reviewsLeft,
  battingCard,
  bowlingCard,
  fallOfWickets,
  wagonWheel,
  overTotals,
  onExit,
  isNets,
  netsLastFeedback,
}: BroadcastHUDProps) {
  const [showScorecard, setShowScorecard] = useState(false);
  const currentOverBalls = recentBalls.slice(-(balls % 6 || (balls > 0 ? 6 : 0)));
  const ballsLeft = oversLimit * 6 - balls;
  const needRuns = target ? Math.max(0, target - runs) : null;

  return (
    <>
      {/* Top Broadcast Strip */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-start justify-between gap-4 p-3 md:p-4">
        {/* Top-left Match Context & Commentary Ticker */}
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-md">
          <div className="flex items-center gap-2.5 bg-[#07101e]/92 border border-white/15 rounded-md px-3 py-1.5 text-xs">
            <span className="font-display font-bold tracking-wider text-amber-400">
              {isNets ? 'PRACTICE NETS' : format === 'TEST' ? `TEST · DAY ${dayNumber} · ${sessionLabel}` : `${format} · INN ${innings}`}
            </span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="text-slate-300 font-mono-num">DRS {reviewsLeft} left</span>
          </div>

          <div
            key={commentary}
            className="animate-ticker-in bg-[#07101e]/90 border border-white/10 rounded-md px-3 py-2 text-xs md:text-sm text-slate-100 leading-snug max-w-sm"
          >
            {commentary}
          </div>

          {isNets && netsLastFeedback && (
            <div className="bg-emerald-950/90 border border-emerald-500/35 rounded-md px-3 py-1.5 text-xs text-emerald-200 font-mono-num flex items-center gap-3">
              <span>{netsLastFeedback.timing}</span>
              <span>·</span>
              <span>{netsLastFeedback.speed} km/h</span>
              <span>·</span>
              <span>{netsLastFeedback.distance}m</span>
            </div>
          )}
        </div>

        {/* Top-right Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <select
            aria-label="Commentary Language"
            value={commentaryLang}
            onChange={(e) => onLangChange(e.target.value as CommentaryLang)}
            className="h-9 px-2.5 rounded-md bg-[#07101e]/92 border border-white/15 text-xs font-medium text-slate-100 focus:outline-none focus:border-emerald-400"
          >
            {(Object.keys(COMMENTARY_PACKS) as CommentaryLang[]).map((k) => (
              <option key={k} value={k}>
                {COMMENTARY_PACKS[k].name}
              </option>
            ))}
          </select>

          <button
            onClick={onToggleVoice}
            title={voiceEnabled ? 'Mute commentary' : 'Unmute commentary'}
            className="h-9 w-9 rounded-md bg-[#07101e]/92 border border-white/15 flex items-center justify-center text-slate-200 hover:text-white hover:border-white/40 transition-colors"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>

          <button
            onClick={onCycleCamera}
            title={`Camera: ${cameraPreset}`}
            className="h-9 px-2.5 rounded-md bg-[#07101e]/92 border border-white/15 flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white hover:border-white/40 whitespace-nowrap shrink-0"
          >
            <Video className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{cameraPreset}</span>
          </button>

          {!isNets && (
            <button
              onClick={() => setShowScorecard(true)}
              className="h-9 px-3 rounded-md bg-[#07101e]/92 border border-white/15 flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:border-amber-300/60 whitespace-nowrap shrink-0"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Scorecard</span>
            </button>
          )}

          <button
            onClick={onExit}
            title="Exit to menu"
            className="h-9 w-9 rounded-md bg-[#07101e]/92 border border-white/15 flex items-center justify-center text-slate-300 hover:text-red-400 hover:border-red-400/50 transition-colors"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Authentic Lower-Third TV Broadcast Scorecard Bar */}
      {!isNets && (
        <div className="pointer-events-auto w-full border-t border-white/15 bg-[#060d19]/96">
          <div className="h-0.5 w-full gold-accent-line" />
          <div className="flex flex-wrap lg:flex-nowrap items-stretch justify-between gap-0 text-xs md:text-sm">
            {/* Left: Main Team Score Block */}
            <div className="flex items-center gap-3 px-4 py-2 border-r border-white/10 min-w-[240px]">
              <div
                className="w-9 h-9 rounded flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0 border border-white/25"
                style={{ backgroundColor: battingTeam.primaryColor }}
              >
                {battingTeam.code}
              </div>
              <div className="flex flex-col leading-tight">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono-num text-xl md:text-2xl font-bold text-white tracking-tight">
                    {runs}/{wickets}
                  </span>
                  <span className="font-mono-num text-xs text-amber-300 font-semibold">
                    ({formatOvers(balls)}/{oversLimit})
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono-num flex items-center gap-2">
                  <span>vs {bowlingTeam.code}</span>
                  <span>·</span>
                  <span>CRR {runRate(runs, balls)}</span>
                  {needRuns !== null && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-300 font-semibold">
                        Need {needRuns} off {Math.max(0, ballsLeft)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Middle: Active Batters */}
            <div className="flex items-center gap-6 px-4 py-2 border-r border-white/10 flex-1 min-w-[260px]">
              <div className="flex flex-col leading-tight min-w-[120px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-white truncate max-w-[130px]">
                    {striker.name}*
                  </span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    {striker.runs} <span className="text-slate-400 font-normal">({striker.balls})</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 mt-0.5 text-slate-400">
                  <span className="truncate max-w-[130px]">{nonStriker.name}</span>
                  <span className="font-mono-num">
                    {nonStriker.runs} <span>({nonStriker.balls})</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Bowler & Current Over Balls */}
            <div className="flex items-center justify-between gap-5 px-4 py-2 min-w-[280px]">
              <div className="flex flex-col leading-tight">
                <span className="font-semibold text-slate-100 truncate max-w-[140px]">
                  {currentBowler.name}
                </span>
                <span className="font-mono-num text-[11px] text-amber-300">
                  {currentBowler.wickets}-{currentBowler.runs} ({formatOvers(currentBowler.balls)})
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {currentOverBalls.length === 0 ? (
                  <span className="text-[11px] text-slate-500">New Over</span>
                ) : (
                  currentOverBalls.map((b, i) => (
                    <div
                      key={i}
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-mono-num text-[11px] font-bold border ${
                        b.isWicket
                          ? 'bg-red-600 text-white border-red-300'
                          : b.runs === 6
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : b.runs === 4
                              ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                              : 'bg-slate-800 text-slate-200 border-white/15'
                      }`}
                    >
                      {b.label}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full TV Broadcast Scorecard Modal */}
      {showScorecard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#0b1322] border border-white/15 text-slate-100 shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between px-6 py-4 bg-[#080f1b] border-b border-white/10">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                  {battingTeam.name} {runs}/{wickets} ({formatOvers(balls)})
                </h2>
                <p className="text-xs text-slate-400">
                  {format} Match · vs {bowlingTeam.name} · CRR {runRate(runs, balls)}
                </p>
              </div>
              <button
                onClick={() => setShowScorecard(false)}
                className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Batting Card */}
              <div className="lg:col-span-2">
                <h3 className="text-sm font-semibold text-amber-300 mb-3">Batting Card</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Batter</th>
                        <th className="py-2 pr-3">Dismissal</th>
                        <th className="py-2 px-2 text-right">R</th>
                        <th className="py-2 px-2 text-right">B</th>
                        <th className="py-2 px-2 text-right">4s</th>
                        <th className="py-2 px-2 text-right">6s</th>
                        <th className="py-2 pl-2 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono-num">
                      {battingCard.map((b) => (
                        <tr key={b.playerId}>
                          <td className="py-2 pr-3 font-sans font-medium text-white">
                            {b.name}{b.playerId === striker.playerId && !b.out ? '*' : ''}
                          </td>
                          <td className="py-2 pr-3 font-sans text-slate-400">{b.out ? b.dismissal : 'not out'}</td>
                          <td className="py-2 px-2 text-right font-bold text-white">{b.runs}</td>
                          <td className="py-2 px-2 text-right text-slate-300">{b.balls}</td>
                          <td className="py-2 px-2 text-right text-emerald-300">{b.fours}</td>
                          <td className="py-2 px-2 text-right text-amber-300">{b.sixes}</td>
                          <td className="py-2 pl-2 text-right text-slate-300">
                            {b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Bowling Card */}
                <h3 className="text-sm font-semibold text-amber-300 mt-6 mb-3">Bowling Figures</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Bowler</th>
                      <th className="py-2 px-2 text-right">O</th>
                      <th className="py-2 px-2 text-right">R</th>
                      <th className="py-2 px-2 text-right">W</th>
                      <th className="py-2 pl-2 text-right">ECON</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono-num">
                    {bowlingCard.map((bw) => (
                      <tr key={bw.playerId}>
                        <td className="py-2 pr-3 font-sans font-medium text-white">{bw.name}</td>
                        <td className="py-2 px-2 text-right text-slate-300">{formatOvers(bw.balls)}</td>
                        <td className="py-2 px-2 text-right text-slate-300">{bw.runs}</td>
                        <td className="py-2 px-2 text-right font-bold text-amber-300">{bw.wickets}</td>
                        <td className="py-2 pl-2 text-right text-slate-300">{runRate(bw.runs, bw.balls)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {fallOfWickets.length > 0 && (
                  <div className="mt-5">
                    <h4 className="text-xs font-semibold text-slate-400 mb-2">Fall of Wickets</h4>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300 font-mono-num">
                      {fallOfWickets.map((f) => (
                        <span key={f.wicketNumber}>
                          {f.wicketNumber}-{f.score} ({f.batterName}, {f.overLabel})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Wagon Wheel + Over Manhattan */}
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-semibold text-amber-300 mb-2">Wagon Wheel</h3>
                  <svg viewBox="0 0 220 220" className="w-full max-w-[220px] mx-auto rounded-full bg-emerald-950 border-2 border-white/20">
                    <circle cx="110" cy="110" r="98" fill="none" stroke="rgba(255,255,255,0.2)" />
                    <circle cx="110" cy="110" r="52" fill="none" stroke="rgba(255,255,255,0.25)" strokeDasharray="4 4" />
                    <rect x="105" y="96" width="10" height="28" fill="#d4bf92" />
                    {wagonWheel.map((w, idx) => {
                      const rad = (w.angleDeg * Math.PI) / 180;
                      const len = w.distance * 92;
                      const x2 = 110 + Math.sin(rad) * len;
                      const y2 = 110 - Math.cos(rad) * len;
                      const color = w.isWicket ? '#ef4444' : w.runs === 6 ? '#facc15' : w.runs === 4 ? '#10b981' : '#38bdf8';
                      return (
                        <line key={idx} x1="110" y1="110" x2={x2} y2={y2} stroke={color} strokeWidth={w.runs >= 4 ? 2.5 : 1.5} opacity="0.9" />
                      );
                    })}
                  </svg>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-amber-300 mb-2">Runs Per Over</h3>
                  <div className="flex items-end gap-2 h-28 border-b border-white/15 pb-1 px-1">
                    {overTotals.length === 0 ? (
                      <div className="text-xs text-slate-500">No overs completed yet</div>
                    ) : (
                      overTotals.map((tot, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1">
                          <span className="text-[10px] font-mono-num text-slate-300">{tot}</span>
                          <div
                            className="w-full bg-emerald-500 rounded-t"
                            style={{ height: `${Math.max(8, Math.min(82, tot * 4))}px` }}
                          />
                          <span className="text-[10px] font-mono-num text-slate-500">{i + 1}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
