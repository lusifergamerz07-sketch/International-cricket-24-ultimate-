import { useState } from 'react';
import { MainMenu } from './components/MainMenu';
import { MatchSetupModal } from './components/MatchSetupModal';
import { MatchView } from './components/MatchView';
import { PlayerCustomizer } from './components/PlayerCustomizer';
import { CareerMode } from './components/CareerMode';
import { AuctionRoom } from './components/AuctionRoom';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import {
  loadCareer,
  loadCustomPlayer,
  loadSettings,
  saveCareer,
  saveCustomPlayer,
  saveSettings,
} from './game/storage';
import type { AppRoute, CareerState, GameSettings, MatchConfig, PlayerProfile } from './game/types';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('menu');
  const [customPlayer, setCustomPlayer] = useState<PlayerProfile>(() => loadCustomPlayer());
  const [career, setCareer] = useState<CareerState>(() => loadCareer());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  const [showSetup, setShowSetup] = useState(false);
  const [setupFormat, setSetupFormat] = useState<'T20' | 'ODI' | 'TEST'>('T20');
  const [activeMatch, setActiveMatch] = useState<MatchConfig | null>(null);
  const [activeFixtureId, setActiveFixtureId] = useState<string | null>(null);

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleSavePlayer = (next: PlayerProfile) => {
    setCustomPlayer(next);
    saveCustomPlayer(next);
  };

  const handleCareerUpgrade = (stat: keyof CareerState['attributes']) => {
    if (career.xp < 100 || career.attributes[stat] >= 99) return;
    const next: CareerState = {
      ...career,
      xp: career.xp - 100,
      attributes: {
        ...career.attributes,
        [stat]: Math.min(99, career.attributes[stat] + 2),
      },
    };
    setCareer(next);
    saveCareer(next);
  };

  const handleStartMatch = (config: MatchConfig, fixtureId?: string) => {
    setShowSetup(false);
    setActiveMatch(config);
    setActiveFixtureId(fixtureId ?? null);
    setRoute('match');
  };

  const handleMatchComplete = (summary: {
    won: boolean;
    playerRuns: number;
    playerBalls: number;
    playerWickets: number;
    playerRunsConceded: number;
    summaryText: string;
  }) => {
    if (!activeFixtureId) return;
    const stages: CareerState['stage'][] = ['Domestic', 'Franchise League', 'International Debut', 'Captain', 'World Legend'];
    const completedCount = career.fixtures.filter((f) => f.completed || f.id === activeFixtureId).length;
    const nextStage = stages[Math.min(stages.length - 1, Math.floor(completedCount / 1.2))];

    const nextCareer: CareerState = {
      ...career,
      stage: nextStage,
      xp: career.xp + (summary.won ? 180 : 90) + summary.playerRuns * 2,
      matches: career.matches + 1,
      runs: career.runs + summary.playerRuns,
      ballsFaced: career.ballsFaced + summary.playerBalls,
      fifties: career.fifties + (summary.playerRuns >= 50 && summary.playerRuns < 100 ? 1 : 0),
      hundreds: career.hundreds + (summary.playerRuns >= 100 ? 1 : 0),
      highestScore: Math.max(career.highestScore, summary.playerRuns),
      wickets: career.wickets + summary.playerWickets,
      runsConceded: career.runsConceded + summary.playerRunsConceded,
      wins: career.wins + (summary.won ? 1 : 0),
      trophies: summary.won
        ? [...career.trophies, `${activeMatch?.careerFixtureTitle ?? 'Career Match'} Winner`]
        : career.trophies,
      fixtures: career.fixtures.map((f) =>
        f.id === activeFixtureId
          ? { ...f, completed: true, result: summary.won ? 'WON' : 'PLAYED' }
          : f
      ),
    };
    setCareer(nextCareer);
    saveCareer(nextCareer);
  };

  const openNets = () => {
    handleStartMatch({
      format: 'NETS',
      overs: 99,
      homeTeamId: customPlayer.teamId,
      awayTeamId: customPlayer.teamId === 'ind' ? 'pak' : 'ind',
      timeOfDay: 'DAY',
      pitchType: 'FLAT',
      difficulty: 'MEDIUM',
      stadiumName: 'International Practice Nets',
      customSquadHome: [customPlayer],
    });
  };

  if (route === 'match' && activeMatch) {
    return (
      <MatchView
        config={activeMatch}
        customPlayer={customPlayer}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onExit={() => {
          setActiveMatch(null);
          setActiveFixtureId(null);
          setRoute('menu');
        }}
        onMatchComplete={activeFixtureId ? handleMatchComplete : undefined}
      />
    );
  }

  if (route === 'customizer') {
    return (
      <PlayerCustomizer
        player={customPlayer}
        onSave={handleSavePlayer}
        onBack={() => setRoute('menu')}
      />
    );
  }

  if (route === 'career') {
    return (
      <CareerMode
        career={career}
        player={customPlayer}
        onUpgrade={handleCareerUpgrade}
        onPlayFixture={(cfg, fixId) => handleStartMatch(cfg, fixId)}
        onBack={() => setRoute('menu')}
      />
    );
  }

  if (route === 'auction') {
    return (
      <AuctionRoom
        onPlayWithSquad={(cfg) => handleStartMatch(cfg)}
        onBack={() => setRoute('menu')}
      />
    );
  }

  if (route === 'multiplayer') {
    return <MultiplayerLobby player={customPlayer} onBack={() => setRoute('menu')} />;
  }

  return (
    <>
      <MainMenu
        customPlayer={customPlayer}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenQuickMatch={(fmt) => {
          setSetupFormat(fmt ?? 'T20');
          setShowSetup(true);
        }}
        onNavigate={(r) => {
          if (r === 'nets') openNets();
          else setRoute(r);
        }}
      />
      {showSetup && (
        <MatchSetupModal
          initialFormat={setupFormat}
          onClose={() => setShowSetup(false)}
          onStart={(cfg) => handleStartMatch(cfg)}
        />
      )}
    </>
  );
}
