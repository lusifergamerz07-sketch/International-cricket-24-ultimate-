import { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, RotateCcw, Home, ShieldCheck } from 'lucide-react';
import { StadiumScene, type CameraPreset } from '../engine/StadiumScene';
import { audioEngine, pickCommentary } from '../game/audio';
import { getTeamById } from '../game/teams';
import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  CommentaryLang,
  DRSReviewData,
  DeliverySpec,
  DeliveryType,
  FallOfWicket,
  Footwork,
  GameSettings,
  MatchConfig,
  PlayerProfile,
  ShotType,
  Team,
  WagonWheelShot,
} from '../game/types';
import { BroadcastHUD } from './BroadcastHUD';
import { BowlingControls, BattingControls } from './JoystickControls';
import { DRSModal } from './DRSModal';

interface MatchViewProps {
  config: MatchConfig;
  customPlayer: PlayerProfile;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onExit: () => void;
  onMatchComplete?: (summary: {
    won: boolean;
    playerRuns: number;
    playerBalls: number;
    playerWickets: number;
    playerRunsConceded: number;
    summaryText: string;
  }) => void;
}

const CAMERA_ORDER: CameraPreset[] = ['BROADCAST', 'BATTING', 'BOWLING', 'DYNAMIC'];

function initBatCard(players: PlayerProfile[]): BatterStats[] {
  return players.map((p) => ({
    playerId: p.id,
    name: p.shortName,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissal: '',
  }));
}

function initBowlCard(players: PlayerProfile[]): BowlerStats[] {
  return players
    .filter((p) => p.role === 'FAST_BOWLER' || p.role === 'SPINNER' || p.role === 'ALL_ROUNDER')
    .concat(players.slice(0, 5))
    .filter((p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx)
    .slice(0, 5)
    .map((p) => ({
      playerId: p.id,
      name: p.shortName,
      balls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
    }));
}

export function MatchView({
  config,
  customPlayer,
  settings,
  onUpdateSettings,
  onExit,
  onMatchComplete,
}: MatchViewProps) {
  const isNets = config.format === 'NETS';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<StadiumScene | null>(null);

  const baseHome = getTeamById(config.homeTeamId);
  const homeTeam: Team = config.customSquadHome
    ? { ...baseHome, players: config.customSquadHome }
    : config.isCareerMatch
      ? { ...baseHome, players: [customPlayer, ...baseHome.players.slice(1)] }
      : baseHome;
  const awayTeam: Team = getTeamById(config.awayTeamId);

  const [innings, setInnings] = useState(1);
  const [userBatting, setUserBatting] = useState(true);
  const battingTeam = userBatting ? homeTeam : awayTeam;
  const bowlingTeam = userBatting ? awayTeam : homeTeam;

  const [runs, setRuns] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [balls, setBalls] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [firstInningsRuns, setFirstInningsRuns] = useState(0);

  const [batCard, setBatCard] = useState<BatterStats[]>(() => initBatCard(homeTeam.players));
  const [bowlCard, setBowlCard] = useState<BowlerStats[]>(() => initBowlCard(awayTeam.players));
  const [strikerIdx, setStrikerIdx] = useState(0);
  const [nonStrikerIdx, setNonStrikerIdx] = useState(1);
  const [nextBatIdx, setNextBatIdx] = useState(2);
  const [bowlerIdx, setBowlerIdx] = useState(0);

  const [recentBalls, setRecentBalls] = useState<BallRecord[]>([]);
  const [fallOfWickets, setFallOfWickets] = useState<FallOfWicket[]>([]);
  const [wagonWheel, setWagonWheel] = useState<WagonWheelShot[]>([]);
  const [overTotals, setOverTotals] = useState<number[]>([]);
  const [currentOverRuns, setCurrentOverRuns] = useState(0);

  const [commentary, setCommentary] = useState(
    isNets
      ? 'Welcome to the Practice Nets! Use the joystick and Drive / Loft / Push buttons.'
      : `Welcome to ${config.stadiumName}. ${homeTeam.name} vs ${awayTeam.name}.`
  );
  const [eventBanner, setEventBanner] = useState<string | null>(null);
  const [reviewsLeft, setReviewsLeft] = useState(config.format === 'TEST' ? 3 : 2);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(settings.cameraPreset);

  // Delivery / Swing state
  const [phase, setPhase] = useState<'ready' | 'running' | 'can_swing' | 'resolving' | 'innings_break' | 'finished'>('ready');
  const [angleDeg, setAngleDeg] = useState(25);
  const [shotType, setShotType] = useState<ShotType>('DRIVE');
  const [footwork, setFootwork] = useState<Footwork>('FRONT');
  const [timingProgress, setTimingProgress] = useState(0);
  const timingRef = useRef(0);
  const swingDoneRef = useRef(false);
  const activeDeliveryRef = useRef<DeliverySpec | null>(null);

  // Bowling user controls
  const [bowlDeliveryType, setBowlDeliveryType] = useState<DeliveryType>('Good Length');
  const [bowlLine, setBowlLine] = useState(0.18);
  const [bowlLength, setBowlLength] = useState(0.45);

  // DRS Review state
  const [drsPrompt, setDrsPrompt] = useState<DRSReviewData | null>(null);
  const [drsMode, setDrsMode] = useState<'prompt' | 'reviewing'>('prompt');
  const [drsCountdown, setDrsCountdown] = useState(12);
  const pendingBallAfterDrsRef = useRef<BallRecord | null>(null);

  // Nets live feedback
  const [netsFeedback, setNetsFeedback] = useState<{ timing: string; speed: number; distance: number } | null>(null);

  // Innings / Match result tracking
  const [matchResultText, setMatchResultText] = useState('');
  const [playerCareerRuns, setPlayerCareerRuns] = useState(0);
  const [playerCareerBalls, setPlayerCareerBalls] = useState(0);
  const [playerCareerWkts, setPlayerCareerWkts] = useState(0);
  const [playerCareerConceded, setPlayerCareerConceded] = useState(0);

  const announce = useCallback(
    (text: string, speakIt = true) => {
      setCommentary(text);
      if (speakIt && settings.voiceCommentary) {
        audioEngine.speak(text, settings.commentaryLang);
      }
    },
    [settings.voiceCommentary, settings.commentaryLang]
  );

  // Sync audio settings
  useEffect(() => {
    audioEngine.lang = settings.commentaryLang;
    audioEngine.voiceEnabled = settings.voiceCommentary;
    audioEngine.setSoundEnabled(settings.stadiumSound);
  }, [settings]);

  // Mount Three.js stadium ONCE
  useEffect(() => {
    if (!mountRef.current) return;
    audioEngine.startAmbience();

    const scene = new StadiumScene(mountRef.current, {
      homeTeam,
      awayTeam,
      battingTeam,
      bowlingTeam,
      format: config.format,
      timeOfDay: config.timeOfDay,
      strikerFace: homeTeam.players[0].face,
      bowlerFace: awayTeam.players[awayTeam.players.length - 1].face,
      isNets,
      onDeliveryPhase: (p) => {
        if (p === 'released') {
          setPhase('can_swing');
          timingRef.current = 0;
          setTimingProgress(0);
        } else if (p === 'bounced') {
          audioEngine.playBounce();
        } else if (p === 'done') {
          if (!swingDoneRef.current && phaseRef.current === 'can_swing') {
            handleSwingRef.current('DEFEND', true);
          } else {
            setPhase((prev) => (prev === 'innings_break' || prev === 'finished' ? prev : 'ready'));
          }
        }
      },
      onBallImpact: (kind) => {
        if (kind === 'bounce') audioEngine.playBounce();
        else if (kind === 'stumps') audioEngine.playStumpsCrash();
        else if (kind === 'boundary') audioEngine.playFireworkBoom();
      },
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update live stadium Jumbotron
  useEffect(() => {
    sceneRef.current?.updateScoreboard({
      batTeamCode: battingTeam.code,
      scoreText: `${runs}/${wickets}`,
      oversText: `${Math.floor(balls / 6)}.${balls % 6}`,
      bannerText: eventBanner ?? (target ? `TARGET ${target}` : `${config.format} MATCH`),
      accent: battingTeam.accentColor,
    });
  }, [runs, wickets, balls, battingTeam.code, battingTeam.accentColor, eventBanner, target, config.format]);

  // Update bowling pitch marker when user is bowling
  useEffect(() => {
    const show = !userBatting && phase === 'ready' && !isNets;
    sceneRef.current?.setBowlingMarker(bowlLine, bowlLength, show);
  }, [userBatting, phase, bowlLine, bowlLength, isNets]);

  // Keep refs for event callbacks
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // Timing needle animation loop while ball approaches batter
  useEffect(() => {
    if (phase !== 'can_swing') return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      timingRef.current = Math.min(1, timingRef.current + dt * 1.15);
      setTimingProgress(timingRef.current);
      if (timingRef.current < 1 && !swingDoneRef.current) {
        raf = requestAnimationFrame(step);
      } else if (!swingDoneRef.current) {
        // Missed the ball -> auto dot/bowled check
        handleSwingRef.current('DEFEND', true);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  // DRS prompt countdown
  useEffect(() => {
    if (!drsPrompt || drsMode !== 'prompt') return;
    if (drsCountdown <= 0) {
      finalizeBallRecord(pendingBallAfterDrsRef.current, drsPrompt.onFieldDecision);
      setDrsPrompt(null);
      return;
    }
    const t = setTimeout(() => setDrsCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drsPrompt, drsMode, drsCountdown]);

  const showBanner = (text: string, ms = 1600) => {
    setEventBanner(text);
    setTimeout(() => setEventBanner((prev) => (prev === text ? null : prev)), ms);
  };

  const finalizeBallRecord = (record: BallRecord | null, decisionOverride?: 'OUT' | 'NOT_OUT') => {
    if (!record) return;
    const isWkt = decisionOverride ? decisionOverride === 'OUT' : record.isWicket;
    const finalRuns = isWkt ? 0 : record.runs;
    const finalLabel = isWkt ? 'W' : finalRuns === 0 ? '•' : String(finalRuns);

    const newBalls = balls + 1;
    const newRuns = runs + finalRuns;
    const newWickets = wickets + (isWkt ? 1 : 0);

    setRuns(newRuns);
    setBalls(newBalls);
    setWickets(newWickets);
    setRecentBalls((prev) => [...prev, { ...record, isWicket: isWkt, runs: finalRuns, label: finalLabel }]);

    if (!isNets) {
      // Update Batting Card
      setBatCard((prev) =>
        prev.map((b, i) => {
          if (i !== strikerIdx) return b;
          const updatedRuns = b.runs + finalRuns;
          if (b.runs < 50 && updatedRuns >= 50) {
            showBanner(`FIFTY! ${b.name}`, 2500);
            announce(pickCommentary(settings.commentaryLang, 'fifty'));
            sceneRef.current?.startCelebration('fifty');
          }
          return {
            ...b,
            runs: updatedRuns,
            balls: b.balls + 1,
            fours: b.fours + (finalRuns === 4 ? 1 : 0),
            sixes: b.sixes + (finalRuns === 6 ? 1 : 0),
            out: isWkt,
            dismissal: isWkt ? `${record.wicketType ?? 'b'} ${record.bowlerName}` : '',
          };
        })
      );

      // Update Bowling Card
      setBowlCard((prev) =>
        prev.map((bw, i) =>
          i !== bowlerIdx
            ? bw
            : {
                ...bw,
                balls: bw.balls + 1,
                runs: bw.runs + finalRuns,
                wickets: bw.wickets + (isWkt ? 1 : 0),
              }
        )
      );

      // Track custom player career stats
      if (battingTeam.players[strikerIdx]?.isCustom) {
        setPlayerCareerRuns((r) => r + finalRuns);
        setPlayerCareerBalls((b) => b + 1);
      }
      if (bowlingTeam.players[bowlerIdx]?.isCustom) {
        if (isWkt) setPlayerCareerWkts((w) => w + 1);
        setPlayerCareerConceded((r) => r + finalRuns);
      }

      if (isWkt) {
        setFallOfWickets((prev) => [
          ...prev,
          {
            wicketNumber: newWickets,
            score: newRuns,
            overLabel: `${Math.floor(newBalls / 6)}.${newBalls % 6}`,
            batterName: batCard[strikerIdx]?.name ?? 'Batter',
          },
        ]);
        if (nextBatIdx < batCard.length) {
          setStrikerIdx(nextBatIdx);
          setNextBatIdx((n) => n + 1);
        }
      }

      if (record.angleDeg !== undefined) {
        setWagonWheel((prev) => [
          ...prev,
          {
            angleDeg: record.angleDeg!,
            distance: finalRuns === 6 ? 1 : finalRuns === 4 ? 0.92 : finalRuns >= 2 ? 0.62 : finalRuns === 1 ? 0.42 : 0.2,
            runs: finalRuns,
            isWicket: isWkt,
          },
        ]);
      }

      // Over completion & strike rotation
      const overRunsNow = currentOverRuns + finalRuns;
      if (newBalls % 6 === 0) {
        setOverTotals((prev) => [...prev, overRunsNow]);
        setCurrentOverRuns(0);
        setBowlerIdx((bi) => (bi + 1) % bowlCard.length);
        if (finalRuns % 2 === 0 && !isWkt) {
          setStrikerIdx(nonStrikerIdx);
          setNonStrikerIdx(strikerIdx);
        }
      } else {
        setCurrentOverRuns(overRunsNow);
        if (finalRuns % 2 === 1 && !isWkt) {
          setStrikerIdx(nonStrikerIdx);
          setNonStrikerIdx(strikerIdx);
        }
      }

      // Check Innings / Match end
      const maxBalls = config.overs * 6;
      const allOut = newWickets >= 10 || newWickets >= batCard.length - 1;
      const inningsDone = newBalls >= maxBalls || allOut;

      if (innings === 1 && inningsDone) {
        setFirstInningsRuns(newRuns);
        setTarget(newRuns + 1);
        setPhase('innings_break');
        announce(`End of innings! ${battingTeam.name} posted ${newRuns}/${newWickets}. Target is ${newRuns + 1}.`);
        return;
      }

      if (innings === 2) {
        const wonChase = target !== null && newRuns >= target;
        if (wonChase || inningsDone) {
          const userWon = wonChase ? userBatting : !userBatting;
          const summary = wonChase
            ? `${battingTeam.name} won by ${Math.max(1, 10 - newWickets)} wickets!`
            : newRuns === firstInningsRuns
              ? 'Match Tied!'
              : `${bowlingTeam.name} won by ${firstInningsRuns - newRuns} runs!`;
          setMatchResultText(summary);
          setPhase('finished');
          sceneRef.current?.startCelebration('win');
          audioEngine.playFireworkBoom();
          announce(summary);
          onMatchComplete?.({
            won: userWon,
            playerRuns: playerCareerRuns + (battingTeam.players[strikerIdx]?.isCustom ? finalRuns : 0),
            playerBalls: playerCareerBalls + (battingTeam.players[strikerIdx]?.isCustom ? 1 : 0),
            playerWickets: playerCareerWkts,
            playerRunsConceded: playerCareerConceded,
            summaryText: summary,
          });
          return;
        }
      }
    }

    setPhase('ready');
  };

  const makeDeliverySpec = (type: DeliveryType, line: number, length: number): DeliverySpec => {
    const map: Record<DeliveryType, { spd: number; sw: number; sp: number }> = {
      'Good Length': { spd: 138, sw: 0.15, sp: 0 },
      Yorker: { spd: 145, sw: 0.25, sp: 0 },
      Bouncer: { spd: 146, sw: 0, sp: 0 },
      Outswinger: { spd: 136, sw: 0.72, sp: 0 },
      Inswinger: { spd: 136, sw: -0.72, sp: 0 },
      'Off-Spin': { spd: 92, sw: 0, sp: -0.68 },
      'Leg-Spin': { spd: 89, sw: 0, sp: 0.72 },
      Googly: { spd: 88, sw: 0, sp: -0.75 },
      'Slower Ball': { spd: 112, sw: 0.12, sp: 0.2 },
    };
    const m = map[type];
    return { type, line, length, speedKmh: m.spd, swing: m.sw, spin: m.sp };
  };

  const startNextBall = () => {
    if (phase !== 'ready') return;
    swingDoneRef.current = false;
    setDrsPrompt(null);

    const aiTypes: DeliveryType[] = ['Good Length', 'Outswinger', 'Inswinger', 'Yorker', 'Bouncer', 'Off-Spin', 'Leg-Spin'];
    const spec = userBatting
      ? makeDeliverySpec(
          aiTypes[Math.floor(Math.random() * aiTypes.length)],
          (Math.random() - 0.5) * 1.1,
          Math.random() * 0.85
        )
      : makeDeliverySpec(bowlDeliveryType, bowlLine, bowlLength);

    activeDeliveryRef.current = spec;
    setPhase('running');
    sceneRef.current?.startDelivery(spec);

    // If user is bowling, AI plays shot automatically after release!
    if (!userBatting && !isNets) {
      setTimeout(() => {
        const aiShots: ShotType[] = ['DRIVE', 'LOFT', 'PUSH', 'DEFEND'];
        const chosen = aiShots[Math.floor(Math.random() * aiShots.length)];
        timingRef.current = 0.25 + Math.random() * 0.65;
        handleSwingRef.current(chosen, false);
      }, 1150);
    }
  };

  const handleSwing = (overrideType?: ShotType, missed = false) => {
    if (swingDoneRef.current || (phaseRef.current !== 'can_swing' && phaseRef.current !== 'running')) return;
    swingDoneRef.current = true;
    setPhase('resolving');

    const chosenShot = overrideType ?? shotType;
    const tVal = timingRef.current;
    const sweetDist = Math.abs(tVal - 0.68);
    const diffMod = config.difficulty === 'EASY' ? 0.08 : config.difficulty === 'HARD' ? -0.05 : 0;
    const timingQuality = missed ? 0.08 : Math.max(0.05, Math.min(1, 1 - sweetDist * 2.15 + diffMod));
    const timingLabel = missed
      ? 'MISSED'
      : sweetDist < 0.09
        ? 'PERFECT'
        : sweetDist < 0.2
          ? 'GOOD'
          : tVal < 0.68
            ? 'EARLY'
            : 'LATE';

    const spec = activeDeliveryRef.current ?? makeDeliverySpec('Good Length', 0, 0.5);
    const roll = Math.random();

    let runsScored = 0;
    let isWicket = false;
    let wicketType = 'BOWLED';
    let triggerDrs: DRSReviewData | null = null;

    if (missed) {
      if (Math.abs(spec.line) < 0.3 && spec.length < 0.72) {
        if (roll < 0.45) {
          isWicket = true;
          wicketType = 'BOWLED';
        } else if (roll < 0.85 && !isNets) {
          isWicket = true;
          wicketType = 'LBW';
          triggerDrs = buildDrsReview('LBW', spec, roll > 0.62 ? 'OUT' : 'NOT_OUT');
        }
      }
    } else if (chosenShot === 'LOFT') {
      if (timingQuality > 0.72 && roll > 0.14) {
        runsScored = 6;
      } else if (timingQuality > 0.52 && roll > 0.22) {
        runsScored = 4;
      } else if (timingQuality < 0.36 || roll < 0.18) {
        isWicket = !isNets;
        wicketType = 'CAUGHT';
      } else {
        runsScored = roll < 0.5 ? 2 : 1;
      }
    } else if (chosenShot === 'DRIVE') {
      if (timingQuality > 0.7 && roll > 0.12) {
        runsScored = 4;
      } else if (timingQuality > 0.44) {
        runsScored = roll < 0.35 ? 2 : 1;
      } else if (timingQuality < 0.25 && roll < 0.3 && !isNets) {
        isWicket = true;
        wicketType = 'CAUGHT_BEHIND';
        triggerDrs = buildDrsReview('CAUGHT_BEHIND', spec, 'OUT');
      } else {
        runsScored = 0;
      }
    } else if (chosenShot === 'PUSH') {
      if (timingQuality > 0.38) {
        runsScored = timingQuality > 0.78 && roll > 0.45 ? 2 : 1;
      } else {
        runsScored = 0;
      }
    } else {
      // DEFEND
      if (timingQuality < 0.18 && roll < 0.22 && !isNets) {
        isWicket = true;
        wicketType = 'LBW';
        triggerDrs = buildDrsReview('LBW', spec, 'OUT');
      } else {
        runsScored = 0;
      }
    }

    // Play realistic audio + commentary
    if (isWicket) {
      if (wicketType === 'BOWLED') audioEngine.playStumpsCrash();
      else audioEngine.playBatCrack('edge');
      audioEngine.swellCrowd('wicket');
      if (!triggerDrs) {
        showBanner('WICKET!', 2200);
        announce(pickCommentary(settings.commentaryLang, 'wicket'));
      } else {
        showBanner('APPEAL! DRS?', 2400);
        announce(pickCommentary(settings.commentaryLang, 'lbwAppeal'));
      }
    } else if (runsScored === 6) {
      audioEngine.playBatCrack('sweet');
      audioEngine.swellCrowd('six');
      showBanner('MASSIVE SIX!', 2200);
      announce(pickCommentary(settings.commentaryLang, 'six'));
    } else if (runsScored === 4) {
      audioEngine.playBatCrack('sweet');
      audioEngine.swellCrowd('four');
      showBanner('FOUR!', 1800);
      announce(pickCommentary(settings.commentaryLang, 'four'));
    } else if (runsScored > 0) {
      audioEngine.playBatCrack('good');
      announce(pickCommentary(settings.commentaryLang, 'single'));
    } else {
      audioEngine.playBatCrack('block');
      announce(pickCommentary(settings.commentaryLang, 'dot'));
    }

    if (isNets) {
      setNetsFeedback({
        timing: `${timingLabel} (${Math.round(timingQuality * 100)}%)`,
        speed: Math.round(70 + timingQuality * 78 + (chosenShot === 'LOFT' ? 14 : 0)),
        distance: runsScored === 6 ? Math.round(88 + timingQuality * 32) : runsScored === 4 ? 68 : runsScored > 0 ? 34 : 12,
      });
    }

    sceneRef.current?.triggerShot({
      shotType: chosenShot,
      angleDeg,
      runs: runsScored,
      isWicket,
      wicketType,
    });

    const record: BallRecord = {
      over: Math.floor(balls / 6),
      ballInOver: (balls % 6) + 1,
      bowlerName: bowlCard[bowlerIdx]?.name ?? 'Bowler',
      batterName: batCard[strikerIdx]?.name ?? 'Batter',
      runs: runsScored,
      isWicket,
      wicketType,
      label: isWicket ? 'W' : runsScored === 0 ? '•' : String(runsScored),
      shotType: chosenShot,
      deliveryType: spec.type,
      timingLabel,
      speedKmh: spec.speedKmh,
      commentary,
      angleDeg,
    };

    if (triggerDrs && reviewsLeft > 0) {
      setTimeout(() => {
        pendingBallAfterDrsRef.current = record;
        setDrsMode('prompt');
        setDrsCountdown(12);
        setDrsPrompt(triggerDrs);
      }, 950);
    } else {
      setTimeout(() => finalizeBallRecord(record), isNets ? 1300 : 1900);
    }
  };

  const handleSwingRef = useRef(handleSwing);
  handleSwingRef.current = handleSwing;

  const buildDrsReview = (
    appealType: 'LBW' | 'CAUGHT_BEHIND',
    spec: DeliverySpec,
    onField: 'OUT' | 'NOT_OUT'
  ): DRSReviewData => {
    const spike = appealType === 'CAUGHT_BEHIND' ? Math.random() < 0.65 : Math.random() < 0.25;
    const pitching: DRSReviewData['pitching'] =
      spec.line < -0.55 ? 'OUTSIDE_LEG' : spec.line > 0.55 ? 'OUTSIDE_OFF' : 'IN_LINE';
    const impact: DRSReviewData['impact'] =
      Math.abs(spec.line) < 0.35 ? 'IN_LINE' : Math.abs(spec.line) < 0.6 ? 'UMPIRES_CALL' : 'OUTSIDE_OFF';
    const wicketsHit: DRSReviewData['wickets'] =
      appealType === 'CAUGHT_BEHIND'
        ? 'MISSING'
        : Math.abs(spec.line) < 0.3 && spec.length < 0.68
          ? 'HITTING'
          : Math.abs(spec.line) < 0.5
            ? 'UMPIRES_CALL'
            : 'MISSING';

    let finalDecision: 'OUT' | 'NOT_OUT' = onField;
    if (appealType === 'CAUGHT_BEHIND') {
      finalDecision = spike ? 'OUT' : 'NOT_OUT';
    } else {
      if (spike || pitching === 'OUTSIDE_LEG' || wicketsHit === 'MISSING') finalDecision = 'NOT_OUT';
      else if (pitching === 'IN_LINE' && impact === 'IN_LINE' && wicketsHit === 'HITTING') finalDecision = 'OUT';
    }

    return {
      appealType,
      onFieldDecision: onField,
      finalDecision,
      pitching,
      impact,
      wickets: wicketsHit,
      ultraEdgeSpike: spike,
      pitchPoint: { x: spec.line * 0.65, y: 0.05, z: 8.4 - spec.length * 7.2 },
      impactPoint: { x: spec.line * 0.38, y: 0.42 + spec.length * 0.22, z: 9.1 },
      stumpPoint: { x: wicketsHit === 'MISSING' ? 0.52 : spec.line * 0.2, y: 0.46, z: 10.06 },
      reviewingSide: userBatting ? 'BATTING' : 'BOWLING',
    };
  };

  // Manual Demo DRS Review Button (so player can inspect Hawk-Eye & UltraEdge anytime!)
  const triggerManualDRS = () => {
    if (phase !== 'ready' || reviewsLeft <= 0) return;
    const spec = activeDeliveryRef.current ?? makeDeliverySpec('Inswinger', 0.08, 0.35);
    const data = buildDrsReview('LBW', spec, 'OUT');
    setDrsMode('reviewing');
    setDrsPrompt(data);
    sceneRef.current?.showDRS(data);
  };

  const handleStartSecondInnings = () => {
    const nextBatTeam = awayTeam;
    const nextBowlTeam = homeTeam;
    setInnings(2);
    setUserBatting(false);
    setRuns(0);
    setWickets(0);
    setBalls(0);
    setBatCard(initBatCard(nextBatTeam.players));
    setBowlCard(initBowlCard(nextBowlTeam.players));
    setStrikerIdx(0);
    setNonStrikerIdx(1);
    setNextBatIdx(2);
    setBowlerIdx(0);
    setRecentBalls([]);
    setFallOfWickets([]);
    setWagonWheel([]);
    setOverTotals([]);
    setCurrentOverRuns(0);
    setPhase('ready');
    sceneRef.current?.updateFacesAndTeams(
      nextBatTeam,
      nextBowlTeam,
      nextBatTeam.players[0].face,
      nextBowlTeam.players[0].face
    );
    announce(`Second innings begins! ${nextBatTeam.name} need ${target} runs to win.`);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') setShotType('DRIVE');
      else if (e.key === '2') setShotType('LOFT');
      else if (e.key === '3') setShotType('PUSH');
      else if (e.key === '4') setShotType('DEFEND');
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setAngleDeg((d) => Math.max(-165, d - 18));
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setAngleDeg((d) => Math.min(165, d + 18));
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setAngleDeg(0);
      else if (e.key === ' ') {
        e.preventDefault();
        if (phase === 'ready' && userBatting) startNextBall();
        else if (phase === 'can_swing' && userBatting) handleSwing();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cycleCamera = () => {
    const idx = CAMERA_ORDER.indexOf(cameraPreset);
    const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    setCameraPreset(next);
    sceneRef.current?.setCameraPreset(next);
    onUpdateSettings({ ...settings, cameraPreset: next as GameSettings['cameraPreset'] });
  };

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#06090f] select-none">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Big Broadcast Event Flash (FOUR! / SIX! / WICKET! / FIFTY!) */}
      {eventBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-24 z-30 flex justify-center px-4">
          <div className="animate-ticker-in px-8 py-2.5 rounded-lg bg-[#07101f]/92 border-2 border-amber-400 shadow-2xl">
            <span className="font-display font-extrabold text-4xl md:text-5xl tracking-wider text-amber-300">
              {eventBanner}
            </span>
          </div>
        </div>
      )}

      {/* Top HUD + Bottom TV Scorecard Wrapper */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
        <BroadcastHUD
          format={config.format}
          innings={innings}
          dayNumber={config.format === 'TEST' ? Math.min(5, innings) : 1}
          sessionLabel={innings === 1 ? 'Morning' : 'Afternoon'}
          battingTeam={battingTeam}
          bowlingTeam={bowlingTeam}
          runs={runs}
          wickets={wickets}
          balls={balls}
          oversLimit={config.overs}
          target={target}
          striker={batCard[strikerIdx] ?? batCard[0]}
          nonStriker={batCard[nonStrikerIdx] ?? batCard[1]}
          currentBowler={bowlCard[bowlerIdx] ?? bowlCard[0]}
          recentBalls={recentBalls}
          commentary={commentary}
          commentaryLang={settings.commentaryLang}
          onLangChange={(lang: CommentaryLang) => onUpdateSettings({ ...settings, commentaryLang: lang })}
          voiceEnabled={settings.voiceCommentary}
          onToggleVoice={() => onUpdateSettings({ ...settings, voiceCommentary: !settings.voiceCommentary })}
          cameraPreset={cameraPreset}
          onCycleCamera={cycleCamera}
          reviewsLeft={reviewsLeft}
          battingCard={batCard}
          bowlingCard={bowlCard}
          fallOfWickets={fallOfWickets}
          wagonWheel={wagonWheel}
          overTotals={overTotals}
          onExit={onExit}
          isNets={isNets}
          netsLastFeedback={netsFeedback}
        />

        {/* Action Controls Dock above TV Scorecard */}
        {phase !== 'innings_break' && phase !== 'finished' && !drsPrompt && (
          <div className="mt-auto pb-2 flex flex-col gap-2">
            {!isNets && phase === 'ready' && reviewsLeft > 0 && recentBalls.length > 0 && (
              <div className="pointer-events-auto flex justify-end px-6">
                <button
                  onClick={triggerManualDRS}
                  className="px-3 py-1.5 rounded bg-[#07101e]/92 border border-amber-400/60 hover:border-amber-300 text-amber-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Replay DRS</span>
                </button>
              </div>
            )}

            {userBatting ? (
              <BattingControls
                angleDeg={angleDeg}
                onAngleChange={setAngleDeg}
                shotType={shotType}
                onShotTypeChange={setShotType}
                footwork={footwork}
                onFootworkChange={setFootwork}
                timingProgress={timingProgress}
                canSwing={phase === 'can_swing'}
                onSwing={(t) => handleSwing(t)}
                awaitingDelivery={phase === 'ready'}
                onReadyBowl={startNextBall}
              />
            ) : (
              <BowlingControls
                deliveryType={bowlDeliveryType}
                onDeliveryTypeChange={setBowlDeliveryType}
                line={bowlLine}
                length={bowlLength}
                onTargetChange={(ln, lg) => {
                  setBowlLine(ln);
                  setBowlLength(lg);
                }}
                canBowl={phase === 'ready'}
                onBowl={startNextBall}
              />
            )}
          </div>
        )}
      </div>

      {/* DRS Review Modal */}
      {drsPrompt && (
        <DRSModal
          mode={drsMode}
          drsData={drsPrompt}
          reviewsLeft={reviewsLeft}
          countdown={drsCountdown}
          onAcceptReview={() => {
            setReviewsLeft((r) => Math.max(0, r - 1));
            setDrsMode('reviewing');
            sceneRef.current?.showDRS(drsPrompt);
          }}
          onDeclineReview={() => {
            const dec = drsPrompt.onFieldDecision;
            setDrsPrompt(null);
            finalizeBallRecord(pendingBallAfterDrsRef.current, dec);
            pendingBallAfterDrsRef.current = null;
          }}
          onComplete={(finalDec) => {
            const overturned = finalDec !== drsPrompt.onFieldDecision;
            announce(
              pickCommentary(settings.commentaryLang, overturned ? 'drsOverturned' : 'drsUpheld')
            );
            sceneRef.current?.clearDRS();
            setDrsPrompt(null);
            if (pendingBallAfterDrsRef.current) {
              finalizeBallRecord(pendingBallAfterDrsRef.current, finalDec);
              pendingBallAfterDrsRef.current = null;
            } else {
              setPhase('ready');
            }
          }}
        />
      )}

      {/* Innings Break Overlay */}
      {phase === 'innings_break' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl bg-[#0a1322] border border-amber-400/50 p-6 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-wider text-amber-400 mb-1">
              END OF 1ST INNINGS
            </div>
            <h2 className="font-display text-4xl font-extrabold text-white mb-2">
              {homeTeam.shortName} {runs}/{wickets}
            </h2>
            <p className="text-sm text-slate-300 mb-6">
              {awayTeam.name} require <span className="text-emerald-300 font-bold">{target} runs</span> in {config.overs} overs to win. Switch to bowling!
            </p>
            <button
              onClick={handleStartSecondInnings}
              className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xl tracking-wide transition-colors"
            >
              START BOWLING
            </button>
          </div>
        </div>
      )}

      {/* Match Finished Trophy Ceremony Overlay */}
      {phase === 'finished' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#0a1322] border border-amber-400/60 p-7 text-center shadow-2xl">
            <Trophy className="w-14 h-14 text-amber-400 mx-auto mb-3" />
            <div className="text-xs font-semibold tracking-wider text-amber-300 mb-1">
              MATCH RESULT
            </div>
            <h2 className="font-display text-4xl font-extrabold text-white mb-2">
              {matchResultText}
            </h2>
            <p className="text-sm text-slate-300 mb-6 font-mono-num">
              {homeTeam.code} {firstInningsRuns} · {awayTeam.code} {runs}/{wickets} ({Math.floor(balls / 6)}.{balls % 6} ov)
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={onExit}
                className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-lg flex items-center gap-2"
              >
                <Home className="w-4 h-4" />
                <span>Main Menu</span>
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-lg border border-white/25 hover:border-white/50 text-slate-200 font-display font-bold text-lg flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rematch</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
