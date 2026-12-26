import { useState } from 'react';
import { X } from 'lucide-react';
import { ALL_TEAMS, getTeamById } from '../game/teams';
import type { Difficulty, MatchConfig, MatchFormat, PitchType, TeamCategory, TimeOfDay } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface MatchSetupModalProps {
  initialFormat?: 'T20' | 'ODI' | 'TEST';
  onClose: () => void;
  onStart: (config: MatchConfig) => void;
}

export function MatchSetupModal({ initialFormat = 'T20', onClose, onStart }: MatchSetupModalProps) {
  const [format, setFormat] = useState<'T20' | 'ODI' | 'TEST'>(initialFormat);
  const [overs, setOvers] = useState(initialFormat === 'T20' ? 2 : initialFormat === 'ODI' ? 5 : 4);
  const [category, setCategory] = useState<TeamCategory>('INTL');
  const [homeId, setHomeId] = useState('pak');
  const [awayId, setAwayId] = useState('ind');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(initialFormat === 'TEST' ? 'DAY' : 'NIGHT');
  const [pitchType, setPitchType] = useState<PitchType>('FLAT');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');

  const filteredTeams = ALL_TEAMS.filter((t) => t.category === category);
  const homeTeam = getTeamById(homeId);
  const awayTeam = getTeamById(awayId);

  const handleCategoryChange = (cat: TeamCategory) => {
    setCategory(cat);
    const list = ALL_TEAMS.filter((t) => t.category === cat);
    if (list.length >= 2) {
      setHomeId(list[0].id);
      setAwayId(list[1].id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0a1322] border border-white/15 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-3xl font-extrabold text-white tracking-wide">
            Match Setup
          </h2>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Format & Category Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">Format</label>
              <div className="flex gap-1.5 bg-[#060c16] p-1 rounded-lg border border-white/10">
                {(['T20', 'ODI', 'TEST'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => {
                      setFormat(f);
                      setOvers(f === 'T20' ? 2 : f === 'ODI' ? 5 : 4);
                      if (f === 'TEST') setTimeOfDay('DAY');
                    }}
                    className={`flex-1 py-2 rounded text-xs font-bold transition-colors ${
                      format === f ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {f === 'TEST' ? 'TEST (Whites)' : f}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">League / Teams</label>
              <div className="flex gap-1.5 bg-[#060c16] p-1 rounded-lg border border-white/10">
                {([
                  ['INTL', 'International (14)'],
                  ['IPL', 'IPL (10)'],
                  ['PSL', 'PSL (6)'],
                ] as Array<[TeamCategory, string]>).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => handleCategoryChange(id)}
                    className={`flex-1 py-2 rounded text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      category === id ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Team Pickers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-emerald-300 mb-2">Your Team (Batting 1st)</label>
              <select
                value={homeId}
                onChange={(e) => setHomeId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm font-medium text-white mb-3"
              >
                {filteredTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (Rating {t.rating})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {homeTeam.players.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex flex-col items-center min-w-[64px]">
                    <PlayerAvatar face={p.face} jerseyColor={homeTeam.primaryColor} accentColor={homeTeam.accentColor} size={46} />
                    <span className="text-[10px] text-slate-300 mt-1 truncate max-w-[64px]">{p.shortName}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-amber-300 mb-2">Opponent Team</label>
              <select
                value={awayId}
                onChange={(e) => setAwayId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm font-medium text-white mb-3"
              >
                {filteredTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (Rating {t.rating})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {awayTeam.players.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex flex-col items-center min-w-[64px]">
                    <PlayerAvatar face={p.face} jerseyColor={awayTeam.primaryColor} accentColor={awayTeam.accentColor} size={46} />
                    <span className="text-[10px] text-slate-300 mt-1 truncate max-w-[64px]">{p.shortName}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Match Conditions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Overs</label>
              <select
                value={overs}
                onChange={(e) => setOvers(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white font-mono-num"
              >
                {[1, 2, 3, 4, 5, 10, 20].map((o) => (
                  <option key={o} value={o}>{o} Overs</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Time of Day</label>
              <select
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay)}
                className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
              >
                <option value="DAY">Day (Sunlit)</option>
                <option value="DUSK">Dusk (Twilight)</option>
                <option value="NIGHT">Night (Floodlights)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Pitch</label>
              <select
                value={pitchType}
                onChange={(e) => setPitchType(e.target.value as PitchType)}
                className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
              >
                <option value="FLAT">Flat Batting</option>
                <option value="GREEN">Green Seam</option>
                <option value="TURNING">Turning Track</option>
                <option value="DUSTY">Dusty Subcontinent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Pro</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button onClick={onClose} className="px-5 py-2.5 rounded-lg border border-white/20 text-sm font-medium text-slate-300 hover:text-white">
              Cancel
            </button>
            <button
              onClick={() =>
                onStart({
                  format: format as MatchFormat,
                  overs,
                  homeTeamId: homeId,
                  awayTeamId: awayId,
                  timeOfDay,
                  pitchType,
                  difficulty,
                  stadiumName: homeTeam.homeStadium,
                })
              }
              className="px-8 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xl tracking-wide"
            >
              PLAY MATCH
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
