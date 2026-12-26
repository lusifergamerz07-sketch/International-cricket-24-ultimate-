import { Volume2, VolumeX } from 'lucide-react';
import { GAME_ASSETS } from '../game/assets';
import { COMMENTARY_PACKS } from '../game/audio';
import type { AppRoute, CommentaryLang, GameSettings, PlayerProfile } from '../game/types';
import { getTeamById } from '../game/teams';
import { PlayerAvatar } from './PlayerAvatar';

interface MainMenuProps {
  customPlayer: PlayerProfile;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onOpenQuickMatch: (presetFormat?: 'T20' | 'ODI' | 'TEST') => void;
  onNavigate: (route: AppRoute) => void;
}

export function MainMenu({
  customPlayer,
  settings,
  onUpdateSettings,
  onOpenQuickMatch,
  onNavigate,
}: MainMenuProps) {
  const playerTeam = getTeamById(customPlayer.teamId);

  const secondaryModes: Array<{
    title: string;
    subtitle: string;
    img: string;
    action: () => void;
  }> = [
    {
      title: 'Career Mode',
      subtitle: 'Rise from Domestic to World Legend',
      img: GAME_ASSETS.careerTrophy,
      action: () => onNavigate('career'),
    },
    {
      title: 'IPL & PSL Auction',
      subtitle: 'Live franchise bidding war & squad builder',
      img: GAME_ASSETS.auctionStage,
      action: () => onNavigate('auction'),
    },
    {
      title: 'Test Cricket',
      subtitle: 'Red ball · 5-day whites · morning sessions',
      img: GAME_ASSETS.testMatch,
      action: () => onOpenQuickMatch('TEST'),
    },
    {
      title: 'Practice Nets',
      subtitle: 'Master Loft, Drive, Push & timing',
      img: GAME_ASSETS.netsPractice,
      action: () => onNavigate('nets'),
    },
    {
      title: 'Online Multiplayer',
      subtitle: 'Live WebSocket rooms & head-to-head play',
      img: GAME_ASSETS.multiplayerArena,
      action: () => onNavigate('multiplayer'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="flex items-center justify-between gap-8 px-6 md:px-10 py-4 border-b border-white/10 bg-[#070d17]">
        <div className="font-display font-extrabold text-xl tracking-wide text-white whitespace-nowrap shrink-0">
          International Cricket 24
        </div>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <button onClick={() => onOpenQuickMatch('T20')} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Play
          </button>
          <button onClick={() => onNavigate('career')} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Career
          </button>
          <button onClick={() => onNavigate('auction')} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Auction
          </button>
          <button onClick={() => onNavigate('multiplayer')} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Multiplayer
          </button>
          <button onClick={() => onNavigate('customizer')} className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Customizer
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onOpenQuickMatch('T20')}
            className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
          >
            Kick Off Match
          </button>
        </div>
      </header>

      {/* Hero Stage */}
      <section className="relative w-full min-h-[460px] flex items-end overflow-hidden border-b border-white/10">
        <img
          src={GAME_ASSETS.stadiumHero}
          alt="International Cricket 24 Floodlit Stadium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06090f] via-[#06090f]/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06090f]/95 via-[#06090f]/45 to-transparent" />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-6 md:px-10 py-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-amber-300 tracking-wide mb-2">
              Ultimate Edition · 14 Nations · IPL &amp; PSL Franchises · DRS Hawk-Eye
            </p>
            <h1 className="font-display text-5xl sm:text-6xl font-extrabold text-white leading-[1.02] tracking-tight text-balance">
              International Cricket 24 Ultimate Edition
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
              Full 3D stadium gameplay with a 360° shot joystick, separate Loft, Drive, and Push controls, UltraEdge &amp; Hawk-Eye DRS reviews, Test matches, Practice Nets, IPL/PSL auctions, and live online multiplayer.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onOpenQuickMatch('T20')}
                className="px-7 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xl tracking-wide transition-colors whitespace-nowrap shrink-0"
              >
                Play Quick Match
              </button>
              <button
                onClick={() => onNavigate('customizer')}
                className="px-6 py-3 rounded-lg border border-white/25 hover:border-white/55 text-white font-display font-bold text-xl tracking-wide transition-colors whitespace-nowrap shrink-0"
              >
                Customize Player
              </button>
            </div>
          </div>

          {/* Player Card & Audio Preferences */}
          <div className="flex flex-col gap-3 w-full max-w-xs">
            <button
              onClick={() => onNavigate('customizer')}
              className="flex items-center gap-3.5 p-3 rounded-xl bg-[#0b1322]/95 border border-white/15 hover:border-amber-300/60 transition-colors text-left"
            >
              <PlayerAvatar
                face={customPlayer.face}
                jerseyColor={playerTeam.primaryColor}
                accentColor={playerTeam.accentColor}
                size={56}
              />
              <div className="min-w-0">
                <div className="font-display font-bold text-xl text-white truncate leading-tight">
                  {customPlayer.name}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  {customPlayer.country} · #{customPlayer.jerseyNumber} · {customPlayer.role.replace('_', ' ')}
                </div>
                <div className="text-xs font-mono-num text-emerald-300 mt-0.5">
                  BAT {customPlayer.batRating} · BOWL {customPlayer.bowlRating}
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0b1322]/92 border border-white/10">
              <select
                aria-label="Commentary Language"
                value={settings.commentaryLang}
                onChange={(e) => onUpdateSettings({ ...settings, commentaryLang: e.target.value as CommentaryLang })}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none flex-1"
              >
                {(Object.keys(COMMENTARY_PACKS) as CommentaryLang[]).map((k) => (
                  <option key={k} value={k} className="bg-[#0b1322]">
                    Commentary: {COMMENTARY_PACKS[k].name}
                  </option>
                ))}
              </select>
              <button
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    voiceCommentary: !settings.voiceCommentary,
                    stadiumSound: !settings.stadiumSound,
                  })
                }
                aria-label="Toggle audio"
                className="text-slate-300 hover:text-white"
              >
                {settings.stadiumSound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Modes Grid */}
      <main className="w-full max-w-7xl mx-auto px-6 md:px-10 py-10 flex-1">
        <h2 className="font-display text-2xl font-bold text-white tracking-wide mb-5">
          Game Modes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {secondaryModes.map((mode) => (
            <button
              key={mode.title}
              onClick={mode.action}
              className="group relative h-52 rounded-xl overflow-hidden border border-white/10 hover:border-emerald-400/70 text-left transition-all bg-[#0b1322]"
            >
              <img
                src={mode.img}
                alt={mode.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050911] via-[#050911]/55 to-transparent" />
              <div className="relative z-10 h-full flex flex-col justify-end p-4">
                <h3 className="font-display font-bold text-xl text-white leading-tight">
                  {mode.title}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-snug">
                  {mode.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
