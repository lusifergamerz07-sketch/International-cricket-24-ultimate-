import { useEffect, useState } from 'react';
import { ArrowLeft, Gavel, Play } from 'lucide-react';
import { GAME_ASSETS } from '../game/assets';
import { audioEngine } from '../game/audio';
import { IPL_TEAMS, PSL_TEAMS, getAuctionPool, getTeamById } from '../game/teams';
import type { MatchConfig, PlayerProfile } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface AuctionRoomProps {
  onPlayWithSquad: (config: MatchConfig) => void;
  onBack: () => void;
}

export function AuctionRoom({ onPlayWithSquad, onBack }: AuctionRoomProps) {
  const [league, setLeague] = useState<'IPL' | 'PSL'>('IPL');
  const franchises = league === 'IPL' ? IPL_TEAMS : PSL_TEAMS;
  const [myTeamId, setMyTeamId] = useState<string>(franchises[0].id);

  const initialPurse = league === 'IPL' ? 10000 : 1200; // ₹100 Cr = 10000 Lakhs | $1.2M = 1200k
  const bidStep = league === 'IPL' ? 50 : 25;

  const [pool, setPool] = useState<PlayerProfile[]>(() => getAuctionPool('IPL'));
  const [lotIdx, setLotIdx] = useState(0);
  const [purse, setPurse] = useState(initialPurse);
  const [mySquad, setMySquad] = useState<PlayerProfile[]>([]);
  const [currentBid, setCurrentBid] = useState(pool[0]?.priceBase ?? 100);
  const [highestBidderId, setHighestBidderId] = useState<string>('');
  const [countdown, setCountdown] = useState(10);
  const [statusText, setStatusText] = useState('Bidding Open');
  const [soldLog, setSoldLog] = useState<Array<{ name: string; team: string; price: number }>>([]);
  const [auctionDone, setAuctionDone] = useState(false);

  const currentPlayer = pool[lotIdx];
  const myTeam = getTeamById(myTeamId);

  const formatMoney = (val: number) =>
    league === 'IPL' ? `₹${(val / 100).toFixed(2)} Cr` : `$${val}k`;

  const switchLeague = (next: 'IPL' | 'PSL') => {
    setLeague(next);
    const list = next === 'IPL' ? IPL_TEAMS : PSL_TEAMS;
    setMyTeamId(list[0].id);
    const newPool = getAuctionPool(next);
    setPool(newPool);
    setLotIdx(0);
    setPurse(next === 'IPL' ? 10000 : 1200);
    setMySquad([]);
    setSoldLog([]);
    setCurrentBid(newPool[0]?.priceBase ?? 100);
    setHighestBidderId('');
    setCountdown(10);
    setStatusText('Bidding Open');
    setAuctionDone(false);
  };

  // Hammer countdown + rival AI bidding war
  useEffect(() => {
    if (auctionDone || !currentPlayer) return;
    if (countdown <= 0) {
      finalizeLot();
      return;
    }
    if (countdown === 3) setStatusText('Going Once...');
    if (countdown === 2) setStatusText('Going Twice...');
    if (countdown === 1) setStatusText('Final Call!');

    const timer = setTimeout(() => {
      // Rival franchise may raise paddle!
      const rating = Math.max(currentPlayer.batRating, currentPlayer.bowlRating);
      const maxCap = league === 'IPL' ? rating * 15 : rating * 2.2;
      if (highestBidderId !== '' && Math.random() < 0.34 && currentBid < maxCap && countdown >= 3) {
        const rivals = franchises.filter((f) => f.id !== myTeamId && f.id !== highestBidderId);
        const rival = rivals[Math.floor(Math.random() * rivals.length)];
        if (rival) {
          setCurrentBid((b) => b + bidStep);
          setHighestBidderId(rival.id);
          setStatusText(`${rival.shortName} raised paddle!`);
          setCountdown(7);
          audioEngine.playBidTick();
          return;
        }
      }
      setCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown, auctionDone, lotIdx, highestBidderId]);

  const handleMyBid = () => {
    if (!currentPlayer || auctionDone) return;
    const nextBid = highestBidderId === '' ? currentBid : currentBid + bidStep;
    if (nextBid > purse) return;
    setCurrentBid(nextBid);
    setHighestBidderId(myTeamId);
    setCountdown(8);
    setStatusText(`You lead at ${formatMoney(nextBid)}!`);
    audioEngine.playBidTick();
  };

  const finalizeLot = () => {
    if (!currentPlayer) return;
    audioEngine.playGavelBang();
    const winnerTeam = highestBidderId ? getTeamById(highestBidderId) : null;
    if (winnerTeam) {
      setSoldLog((prev) => [{ name: currentPlayer.name, team: winnerTeam.shortName, price: currentBid }, ...prev.slice(0, 11)]);
      if (winnerTeam.id === myTeamId) {
        setPurse((p) => Math.max(0, p - currentBid));
        setMySquad((s) => [...s, currentPlayer]);
      }
      setStatusText(`SOLD to ${winnerTeam.name}!`);
    } else {
      setStatusText('UNSOLD');
    }

    setTimeout(() => {
      if (lotIdx + 1 >= pool.length) {
        setAuctionDone(true);
      } else {
        const nextLot = pool[lotIdx + 1];
        setLotIdx((i) => i + 1);
        setCurrentBid(nextLot.priceBase ?? 100);
        setHighestBidderId('');
        setCountdown(9);
        setStatusText('Bidding Open');
      }
    }, 1100);
  };

  const launchAuctionMatch = () => {
    const opp = franchises.find((f) => f.id !== myTeamId) ?? franchises[0];
    const combinedSquad = [...mySquad, ...myTeam.players].filter(
      (p, idx, arr) => arr.findIndex((x) => x.name === p.name) === idx
    ).slice(0, 11);
    onPlayWithSquad({
      format: 'T20',
      overs: 2,
      homeTeamId: myTeamId,
      awayTeamId: opp.id,
      timeOfDay: 'NIGHT',
      pitchType: 'FLAT',
      difficulty: 'MEDIUM',
      stadiumName: myTeam.homeStadium,
      customSquadHome: combinedSquad,
    });
  };

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      <header className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#070d17]">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display font-extrabold text-2xl tracking-wide text-white">
          {league} Live Franchise Auction
        </h1>
        <div className="flex items-center gap-2">
          {(['IPL', 'PSL'] as const).map((l) => (
            <button
              key={l}
              onClick={() => switchLeague(l)}
              className={`px-3.5 py-1.5 rounded text-xs font-bold ${
                league === l ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </header>

      <section className="relative h-44 overflow-hidden border-b border-white/10">
        <img
          src={GAME_ASSETS.auctionStage}
          alt="Franchise Auction Stage"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06090f] via-[#06090f]/65 to-transparent" />
        <div className="relative z-10 max-w-6xl mx-auto h-full px-6 flex items-end pb-5 justify-between gap-4">
          <div className="flex items-center gap-4">
            <select
              value={myTeamId}
              onChange={(e) => setMyTeamId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#0b1322] border border-amber-400/50 text-sm font-semibold text-white"
            >
              {franchises.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <div className="text-sm font-mono-num text-emerald-300 font-bold">
              Purse: {formatMoney(purse)}
            </div>
          </div>

          <button
            onClick={launchAuctionMatch}
            className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play With Squad ({mySquad.length})</span>
          </button>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Lot Podium */}
        <div className="lg:col-span-2 rounded-xl bg-[#0b1322] border border-amber-400/40 p-6 flex flex-col justify-between gap-6">
          {auctionDone || !currentPlayer ? (
            <div className="text-center py-12">
              <Gavel className="w-12 h-12 text-amber-400 mx-auto mb-3" />
              <h2 className="font-display text-4xl font-extrabold text-white">Auction Complete!</h2>
              <p className="text-sm text-slate-400 mt-2">
                You signed {mySquad.length} marquee players for {myTeam.name}.
              </p>
              <button
                onClick={launchAuctionMatch}
                className="mt-6 px-7 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-xl"
              >
                TAKE YOUR SQUAD TO THE PITCH
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                <PlayerAvatar
                  face={currentPlayer.face}
                  jerseyColor={myTeam.primaryColor}
                  accentColor={myTeam.accentColor}
                  size={120}
                />
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-xs font-semibold text-amber-300 mb-1">
                    Lot {lotIdx + 1} of {pool.length} · {currentPlayer.country}
                  </div>
                  <h2 className="font-display text-4xl font-extrabold text-white">
                    {currentPlayer.name}
                  </h2>
                  <p className="text-sm text-slate-400 mt-0.5">
                    {currentPlayer.role.replace('_', ' ')} · {currentPlayer.batHand} · {currentPlayer.bowlStyle}
                  </p>
                  <div className="flex justify-center sm:justify-start gap-4 mt-3 font-mono-num text-sm">
                    <span className="text-emerald-300">BAT {currentPlayer.batRating}</span>
                    <span className="text-amber-300">BOWL {currentPlayer.bowlRating}</span>
                    <span className="text-slate-300">Base {formatMoney(currentPlayer.priceBase ?? 100)}</span>
                  </div>
                </div>
                <div className="text-center px-4 py-3 rounded-xl bg-[#060d18] border border-white/10 min-w-[100px]">
                  <div className="text-[10px] text-slate-400 font-semibold">HAMMER</div>
                  <div className="font-mono-num text-4xl font-bold text-amber-400">{countdown}</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl bg-[#060c16] border border-white/10">
                <div>
                  <div className="text-xs text-slate-400">{statusText}</div>
                  <div className="font-mono-num text-3xl font-extrabold text-white">
                    {formatMoney(currentBid)}
                  </div>
                  <div className="text-xs text-amber-300 mt-0.5">
                    {highestBidderId ? `Leading: ${getTeamById(highestBidderId).name}` : 'Opening Bid'}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleMyBid}
                    disabled={highestBidderId === myTeamId || currentBid + bidStep > purse}
                    className="px-7 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-extrabold text-xl tracking-wide flex items-center gap-2"
                  >
                    <Gavel className="w-5 h-5" />
                    <span>RAISE BID (+{formatMoney(bidStep)})</span>
                  </button>
                  <button
                    onClick={() => setCountdown(0)}
                    className="px-4 py-3 rounded-lg border border-white/20 hover:border-white/50 text-xs font-semibold text-slate-300"
                  >
                    Pass Lot
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right: My Signed Squad + Sold Feed */}
        <div className="space-y-5">
          <div className="rounded-xl bg-[#0b1322] border border-white/10 p-5">
            <h3 className="font-display font-bold text-xl text-white mb-3">
              {myTeam.shortName} Signed Players ({mySquad.length})
            </h3>
            {mySquad.length === 0 ? (
              <p className="text-xs text-slate-400">Raise your paddle to win marquee signings.</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-y-auto text-sm">
                {mySquad.map((p) => (
                  <li key={p.id} className="flex justify-between items-center border-b border-white/5 pb-1.5">
                    <span className="text-white font-medium">{p.name}</span>
                    <span className="text-xs text-emerald-300 font-mono-num">
                      {Math.max(p.batRating, p.bowlRating)} OVR
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl bg-[#0b1322] border border-white/10 p-5">
            <h3 className="font-display font-bold text-xl text-white mb-3">Sold History</h3>
            <ul className="space-y-1.5 text-xs font-mono-num max-h-48 overflow-y-auto">
              {soldLog.map((s, i) => (
                <li key={i} className="flex justify-between text-slate-300">
                  <span className="font-sans text-white truncate max-w-[140px]">{s.name}</span>
                  <span>{s.team} · {formatMoney(s.price)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
