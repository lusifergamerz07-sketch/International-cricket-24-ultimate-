import { ArrowLeft, Trophy, TrendingUp, CheckCircle2, Play } from 'lucide-react';
import { GAME_ASSETS } from '../game/assets';
import { getTeamById } from '../game/teams';
import type { CareerFixture, CareerState, MatchConfig, PlayerProfile } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface CareerModeProps {
  career: CareerState;
  player: PlayerProfile;
  onUpgrade: (stat: keyof CareerState['attributes']) => void;
  onPlayFixture: (config: MatchConfig, fixtureId: string) => void;
  onBack: () => void;
}

const STAGES: CareerState['stage'][] = [
  'Domestic',
  'Franchise League',
  'International Debut',
  'Captain',
  'World Legend',
];

export function CareerMode({ career, player, onUpgrade, onPlayFixture, onBack }: CareerModeProps) {
  const team = getTeamById(player.teamId);
  const avg = career.matches > 0 ? (career.runs / Math.max(1, career.matches)).toFixed(1) : '0.0';
  const sr = career.ballsFaced > 0 ? ((career.runs / career.ballsFaced) * 100).toFixed(1) : '0.0';

  const startFixture = (f: CareerFixture) => {
    const opp = getTeamById(f.opponentTeamId);
    onPlayFixture(
      {
        format: f.format,
        overs: f.overs,
        homeTeamId: player.teamId,
        awayTeamId: f.opponentTeamId,
        timeOfDay: f.timeOfDay,
        pitchType: 'FLAT',
        difficulty: 'MEDIUM',
        stadiumName: opp.homeStadium,
        isCareerMatch: true,
        careerFixtureTitle: f.title,
      },
      f.id
    );
  };

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#070d17]">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display font-extrabold text-2xl tracking-wide text-white">Career Mode</h1>
        <div className="font-mono-num text-sm font-bold text-amber-300">{career.xp} XP</div>
      </header>

      {/* Hero Career Banner */}
      <section className="relative h-56 overflow-hidden border-b border-white/10">
        <img
          src={GAME_ASSETS.careerTrophy}
          alt="Career Championship Trophy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06090f] via-[#06090f]/75 to-transparent" />
        <div className="relative z-10 max-w-6xl mx-auto h-full px-6 flex items-center gap-5">
          <PlayerAvatar face={player.face} jerseyColor={team.primaryColor} accentColor={team.accentColor} size={88} />
          <div>
            <div className="text-xs font-semibold text-amber-300 tracking-wide mb-1">
              {career.stage} · {team.name}
            </div>
            <h2 className="font-display text-4xl font-extrabold text-white leading-tight">{player.name}</h2>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 font-mono-num mt-2">
              <span>MAT {career.matches}</span>
              <span>·</span>
              <span>RUNS {career.runs}</span>
              <span>·</span>
              <span>AVG {avg}</span>
              <span>·</span>
              <span>SR {sr}</span>
              <span>·</span>
              <span>WKTS {career.wickets}</span>
              <span>·</span>
              <span>WINS {career.wins}</span>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Fixtures Ladder */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="font-display font-bold text-2xl text-white">Career Pathway</h3>
          <div className="flex flex-wrap gap-2 pb-2">
            {STAGES.map((st) => {
              const active = career.stage === st;
              return (
                <span
                  key={st}
                  className={`text-xs font-semibold px-3 py-1 rounded ${
                    active ? 'bg-amber-400 text-slate-950' : 'text-slate-400 border border-white/10'
                  }`}
                >
                  {st}
                </span>
              );
            })}
          </div>

          <div className="space-y-3">
            {career.fixtures.map((f) => {
              const opp = getTeamById(f.opponentTeamId);
              return (
                <div
                  key={f.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#0b1322] border border-white/10"
                >
                  <div>
                    <div className="text-xs text-amber-300 font-medium">
                      {f.stage} · {f.format} · {f.overs} Overs · {f.timeOfDay}
                    </div>
                    <div className="font-display font-bold text-xl text-white mt-0.5">{f.title}</div>
                    <div className="text-xs text-slate-400">{opp.homeStadium}</div>
                  </div>

                  {f.completed ? (
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{f.result ?? 'Completed'}</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => startFixture(f)}
                      className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play Match</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* XP Training & Trophies */}
        <div className="space-y-6">
          <div className="rounded-xl bg-[#0b1322] border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-2 font-display font-bold text-xl text-white">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              <span>Training Upgrades</span>
            </div>
            {(Object.keys(career.attributes) as Array<keyof CareerState['attributes']>).map((stat) => (
              <div key={stat} className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="capitalize text-slate-300">{stat}</span>
                    <span className="font-mono-num text-white font-bold">{career.attributes[stat]}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${Math.min(100, career.attributes[stat])}%` }}
                    />
                  </div>
                </div>
                <button
                  disabled={career.xp < 100 || career.attributes[stat] >= 99}
                  onClick={() => onUpgrade(stat)}
                  className="px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  +2 (100 XP)
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#0b1322] border border-white/10 p-5">
            <div className="flex items-center gap-2 font-display font-bold text-xl text-white mb-3">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span>Trophy Cabinet</span>
            </div>
            {career.trophies.length === 0 ? (
              <p className="text-xs text-slate-400">Win career fixtures to earn championship trophies.</p>
            ) : (
              <ul className="space-y-1.5 text-sm text-amber-200">
                {career.trophies.map((tr, i) => (
                  <li key={i}>{tr}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
