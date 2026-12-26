export type AppRoute =
  | 'menu'
  | 'match'
  | 'career'
  | 'auction'
  | 'nets'
  | 'multiplayer'
  | 'customizer';

export type MatchFormat = 'T20' | 'ODI' | 'TEST' | 'NETS';
export type TimeOfDay = 'DAY' | 'DUSK' | 'NIGHT';
export type PitchType = 'GREEN' | 'FLAT' | 'TURNING' | 'DUSTY';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type ShotType = 'DRIVE' | 'LOFT' | 'PUSH' | 'DEFEND';
export type Footwork = 'FRONT' | 'BACK';

export type CommentaryLang = 'en' | 'ur' | 'hi' | 'pa' | 'es';

export type HairStyle = 'fade' | 'short' | 'curly' | 'long' | 'spikes' | 'buzz' | 'turban';
export type BeardStyle = 'clean' | 'stubble' | 'trimmed' | 'full' | 'goatee' | 'mustache';
export type PlayerRole = 'BATTER' | 'FAST_BOWLER' | 'SPINNER' | 'ALL_ROUNDER' | 'KEEPER';

export interface PlayerFaceConfig {
  skinTone: string;
  hairColor: string;
  hairStyle: HairStyle;
  beardStyle: BeardStyle;
  eyeColor: string;
  jawWidth: number; // 0.85 - 1.15
  glasses?: boolean;
  headgear?: 'none' | 'cap' | 'helmet';
}

export interface PlayerProfile {
  id: string;
  name: string;
  shortName: string;
  country: string;
  teamId: string;
  role: PlayerRole;
  batHand: 'RHB' | 'LHB';
  bowlStyle: string;
  jerseyNumber: number;
  batRating: number;
  bowlRating: number;
  fieldRating: number;
  face: PlayerFaceConfig;
  isCustom?: boolean;
  priceBase?: number; // in Lakhs (IPL) or USD thousands (PSL)
}

export type TeamCategory = 'INTL' | 'IPL' | 'PSL';

export interface Team {
  id: string;
  name: string;
  shortName: string;
  code: string;
  category: TeamCategory;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  capColor: string;
  flagColors: [string, string, string];
  homeStadium: string;
  rating: number;
  players: PlayerProfile[];
}

export interface MatchConfig {
  format: MatchFormat;
  overs: number;
  homeTeamId: string;
  awayTeamId: string;
  timeOfDay: TimeOfDay;
  pitchType: PitchType;
  difficulty: Difficulty;
  stadiumName: string;
  customSquadHome?: PlayerProfile[];
  isCareerMatch?: boolean;
  careerFixtureTitle?: string;
}

export type DeliveryType =
  | 'Good Length'
  | 'Yorker'
  | 'Bouncer'
  | 'Outswinger'
  | 'Inswinger'
  | 'Off-Spin'
  | 'Leg-Spin'
  | 'Googly'
  | 'Slower Ball';

export interface DeliverySpec {
  type: DeliveryType;
  line: number; // -1 (leg) to +1 (off)
  length: number; // 0 (full/yorker) to 1 (short/bouncer)
  speedKmh: number;
  swing: number; // -1 to +1 lateral movement in air
  spin: number; // -1 to +1 lateral deviation off pitch
}

export interface BatterStats {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissal: string;
}

export interface BowlerStats {
  playerId: string;
  name: string;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overLabel: string;
  batterName: string;
}

export interface WagonWheelShot {
  angleDeg: number;
  distance: number; // 0..1
  runs: number;
  isWicket: boolean;
}

export interface BallRecord {
  over: number;
  ballInOver: number;
  bowlerName: string;
  batterName: string;
  runs: number;
  isWicket: boolean;
  wicketType?: string;
  isExtra?: boolean;
  extraType?: 'WD' | 'NB';
  label: string;
  shotType?: ShotType;
  deliveryType: DeliveryType;
  timingLabel?: string;
  speedKmh: number;
  commentary: string;
  angleDeg?: number;
}

export interface DRSReviewData {
  appealType: 'LBW' | 'CAUGHT_BEHIND';
  onFieldDecision: 'OUT' | 'NOT_OUT';
  finalDecision: 'OUT' | 'NOT_OUT';
  pitching: 'IN_LINE' | 'OUTSIDE_OFF' | 'OUTSIDE_LEG';
  impact: 'IN_LINE' | 'UMPIRES_CALL' | 'OUTSIDE_OFF';
  wickets: 'HITTING' | 'UMPIRES_CALL' | 'MISSING';
  ultraEdgeSpike: boolean;
  impactPoint: { x: number; y: number; z: number };
  pitchPoint: { x: number; y: number; z: number };
  stumpPoint: { x: number; y: number; z: number };
  reviewingSide: 'BATTING' | 'BOWLING';
}

export interface CareerFixture {
  id: string;
  stage: string;
  title: string;
  opponentTeamId: string;
  format: MatchFormat;
  overs: number;
  timeOfDay: TimeOfDay;
  completed: boolean;
  result?: string;
}

export interface CareerState {
  stage: 'Domestic' | 'Franchise League' | 'International Debut' | 'Captain' | 'World Legend';
  xp: number;
  matches: number;
  runs: number;
  ballsFaced: number;
  fifties: number;
  hundreds: number;
  highestScore: number;
  wickets: number;
  runsConceded: number;
  wins: number;
  trophies: string[];
  attributes: {
    power: number;
    timing: number;
    bowling: number;
    fitness: number;
  };
  fixtures: CareerFixture[];
}

export interface GameSettings {
  commentaryLang: CommentaryLang;
  voiceCommentary: boolean;
  stadiumSound: boolean;
  cameraPreset: 'BROADCAST' | 'BATTING' | 'BOWLING' | 'DYNAMIC';
}

export interface AuctionLeagueState {
  league: 'IPL' | 'PSL';
  myTeamId: string;
  purseRemaining: number;
  mySquad: PlayerProfile[];
  soldHistory: Array<{ playerName: string; teamShort: string; price: number; status: 'SOLD' | 'UNSOLD' }>;
}
