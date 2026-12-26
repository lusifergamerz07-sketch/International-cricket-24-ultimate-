import { DEFAULT_CUSTOM_PLAYER } from './teams';
import type { CareerState, GameSettings, PlayerProfile } from './types';

const KEYS = {
  customPlayer: 'ic24_custom_player_v1',
  career: 'ic24_career_v1',
  settings: 'ic24_settings_v1',
};

export function createInitialCareer(): CareerState {
  return {
    stage: 'Domestic',
    xp: 250,
    matches: 0,
    runs: 0,
    ballsFaced: 0,
    fifties: 0,
    hundreds: 0,
    highestScore: 0,
    wickets: 0,
    runsConceded: 0,
    wins: 0,
    trophies: [],
    attributes: {
      power: 72,
      timing: 74,
      bowling: 68,
      fitness: 76,
    },
    fixtures: [
      {
        id: 'fix_1',
        stage: 'Domestic',
        title: 'Domestic T20 Opener vs Scotland',
        opponentTeamId: 'sco',
        format: 'T20',
        overs: 2,
        timeOfDay: 'DAY',
        completed: false,
      },
      {
        id: 'fix_2',
        stage: 'Franchise League',
        title: 'PSL Derby vs Lahore Qalandars',
        opponentTeamId: 'lq',
        format: 'T20',
        overs: 5,
        timeOfDay: 'NIGHT',
        completed: false,
      },
      {
        id: 'fix_3',
        stage: 'Franchise League',
        title: 'IPL Thriller vs Mumbai Indians',
        opponentTeamId: 'mi',
        format: 'T20',
        overs: 5,
        timeOfDay: 'NIGHT',
        completed: false,
      },
      {
        id: 'fix_4',
        stage: 'International Debut',
        title: 'International Clash vs England',
        opponentTeamId: 'eng',
        format: 'ODI',
        overs: 5,
        timeOfDay: 'DUSK',
        completed: false,
      },
      {
        id: 'fix_5',
        stage: 'Captain',
        title: 'Test Match Classic vs Australia',
        opponentTeamId: 'aus',
        format: 'TEST',
        overs: 4,
        timeOfDay: 'DAY',
        completed: false,
      },
      {
        id: 'fix_6',
        stage: 'World Legend',
        title: 'Grand Final vs India',
        opponentTeamId: 'ind',
        format: 'T20',
        overs: 5,
        timeOfDay: 'NIGHT',
        completed: false,
      },
    ],
  };
}

export function loadCustomPlayer(): PlayerProfile {
  try {
    const raw = localStorage.getItem(KEYS.customPlayer);
    if (!raw) return DEFAULT_CUSTOM_PLAYER;
    return { ...DEFAULT_CUSTOM_PLAYER, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CUSTOM_PLAYER;
  }
}

export function saveCustomPlayer(player: PlayerProfile) {
  try {
    localStorage.setItem(KEYS.customPlayer, JSON.stringify(player));
  } catch {
    // ignore storage errors
  }
}

export function loadCareer(): CareerState {
  try {
    const raw = localStorage.getItem(KEYS.career);
    if (!raw) return createInitialCareer();
    return { ...createInitialCareer(), ...JSON.parse(raw) };
  } catch {
    return createInitialCareer();
  }
}

export function saveCareer(career: CareerState) {
  try {
    localStorage.setItem(KEYS.career, JSON.stringify(career));
  } catch {
    // ignore
  }
}

export function loadSettings(): GameSettings {
  const defaults: GameSettings = {
    commentaryLang: 'en',
    voiceCommentary: true,
    stadiumSound: true,
    cameraPreset: 'BROADCAST',
  };
  try {
    const raw = localStorage.getItem(KEYS.settings);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
