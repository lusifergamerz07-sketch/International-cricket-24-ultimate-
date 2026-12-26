import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Users, Send, Copy, Check } from 'lucide-react';
import { GAME_ASSETS } from '../game/assets';
import { INTERNATIONAL_TEAMS, getTeamById } from '../game/teams';
import type { PlayerProfile } from '../game/types';

interface RoomPlayer {
  id: string;
  name: string;
  teamId: string;
  side: 'host' | 'guest';
  connected: boolean;
}

interface RoomState {
  code: string;
  format: 'T20' | 'ODI' | 'TEST';
  oversLimit: number;
  status: 'lobby' | 'playing' | 'finished';
  players: RoomPlayer[];
  battingSide: 'host' | 'guest';
  innings: number;
  score: {
    host: { runs: number; wickets: number; balls: number };
    guest: { runs: number; wickets: number; balls: number };
  };
  pendingDelivery: {
    deliveryType: string;
    line: number;
    length: number;
    speed: number;
    seq: number;
  } | null;
  events: Array<{ seq: number; label: string; commentary: string; over: number; ball: number }>;
  chat: Array<{ id: string; sender: string; text: string }>;
  winnerSide: 'host' | 'guest' | 'draw' | null;
}

interface MultiplayerLobbyProps {
  player: PlayerProfile;
  onBack: () => void;
}

export function MultiplayerLobby({ player, onBack }: MultiplayerLobbyProps) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(player.name);
  const [teamId, setTeamId] = useState(player.teamId);
  const [joinCode, setJoinCode] = useState('');
  const [format, setFormat] = useState<'T20' | 'ODI'>('T20');
  const [overs, setOvers] = useState(2);

  const [mySide, setMySide] = useState<'host' | 'guest' | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [openRooms, setOpenRooms] = useState<Array<{ code: string; format: string; oversLimit: number; hostName: string }>>([]);
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const [deliveryType, setDeliveryType] = useState('Good Length');

  const fetchOpenRooms = () => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d) => setOpenRooms(d.rooms ?? []))
      .catch(() => {});
  };

  useEffect(() => {
    fetchOpenRooms();
    const interval = setInterval(fetchOpenRooms, 5000);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setError(null);
    };
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setError('Connection unavailable. Retrying...');

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'room_joined') {
          setMySide(msg.side);
          setRoom(msg.room);
          setError(null);
        } else if (msg.type === 'room_state' || msg.type === 'match_started' || msg.type === 'delivery_bowled' || msg.type === 'ball_resolved') {
          setRoom(msg.room);
        } else if (msg.type === 'chat_message') {
          setRoom((prev) => (prev ? { ...prev, chat: [...prev.chat, msg.item].slice(-20) } : prev));
        } else if (msg.type === 'error') {
          setError(msg.message);
        }
      } catch {
        // ignore bad payload
      }
    };

    return () => {
      clearInterval(interval);
      ws.close();
    };
  }, []);

  const send = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const isMyTurnToBat = room && mySide === room.battingSide;
  const isMyTurnToBowl = room && mySide && mySide !== room.battingSide;

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#070d17]">
        <button
          onClick={() => {
            if (room) send({ type: 'leave_room' });
            onBack();
          }}
          className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display font-extrabold text-2xl tracking-wide text-white">
          Online Multiplayer
        </h1>
        <span className={`text-xs font-medium ${connected ? 'text-emerald-400' : 'text-amber-400'}`}>
          {connected ? 'Server Live' : 'Connecting...'}
        </span>
      </header>

      <section className="relative h-44 overflow-hidden border-b border-white/10">
        <img
          src={GAME_ASSETS.multiplayerArena}
          alt="Multiplayer Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06090f] via-[#06090f]/55 to-transparent" />
        <div className="relative z-10 max-w-5xl mx-auto h-full px-6 flex items-end pb-5">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">
              Real-Time WebSocket Rooms
            </h2>
            <p className="text-xs text-slate-300">
              Share your room code with a friend in another tab or device for live head-to-head cricket.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {error && (
          <div className="mb-5 px-4 py-2.5 rounded-lg bg-red-950/70 border border-red-500/40 text-sm text-red-200">
            {error}
          </div>
        )}

        {!room ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Create / Join Controls */}
            <div className="rounded-xl bg-[#0b1322] border border-white/10 p-6 space-y-4">
              <h3 className="font-display font-bold text-2xl text-white">Create Match Room</h3>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Display Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Team</label>
                  <select
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
                  >
                    {INTERNATIONAL_TEAMS.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Overs</label>
                  <select
                    value={overs}
                    onChange={(e) => setOvers(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white font-mono-num"
                  >
                    {[1, 2, 5, 10].map((o) => <option key={o} value={o}>{o} Overs</option>)}
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                {(['T20', 'ODI'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFormat(f)}
                    className={`flex-1 py-2 rounded text-xs font-bold ${format === f ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                disabled={!connected}
                onClick={() => send({ type: 'create_room', name, teamId, format, oversLimit: overs })}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 text-slate-950 font-display font-extrabold text-xl"
              >
                CREATE ROOM
              </button>
            </div>

            {/* Join Room */}
            <div className="rounded-xl bg-[#0b1322] border border-white/10 p-6 space-y-5">
              <div>
                <h3 className="font-display font-bold text-2xl text-white mb-3">Join With Code</h3>
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="E.g. K7M2P9"
                    maxLength={6}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white font-mono-num uppercase tracking-widest"
                  />
                  <button
                    disabled={!connected || joinCode.trim().length < 4}
                    onClick={() => send({ type: 'join_room', code: joinCode, name, teamId })}
                    className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 text-slate-950 font-display font-bold text-lg"
                  >
                    JOIN
                  </button>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4">
                <h4 className="text-xs font-semibold text-slate-400 mb-2">Open Lobby Rooms</h4>
                {openRooms.length === 0 ? (
                  <p className="text-xs text-slate-500">No open rooms yet. Create one to invite an opponent.</p>
                ) : (
                  <div className="space-y-2">
                    {openRooms.map((r) => (
                      <div key={r.code} className="flex items-center justify-between px-3 py-2 rounded bg-[#060c16] border border-white/10 text-xs">
                        <span>
                          <span className="font-mono-num font-bold text-amber-300">{r.code}</span> · {r.hostName} ({r.format}, {r.oversLimit} ov)
                        </span>
                        <button
                          onClick={() => send({ type: 'join_room', code: r.code, name, teamId })}
                          className="text-emerald-400 font-semibold hover:text-emerald-300"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Live Synced Match Board */}
            <div className="lg:col-span-2 rounded-xl bg-[#0b1322] border border-white/10 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono-num text-2xl font-bold text-amber-300 tracking-widest">
                    {room.code}
                  </span>
                  <button onClick={copyCode} className="text-xs text-slate-300 hover:text-white flex items-center gap-1">
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Users className="w-4 h-4" />
                  <span>{room.players.length}/2 Players · {room.format} ({room.oversLimit} ov)</span>
                </div>
              </div>

              {/* Players Scoreboard */}
              <div className="grid grid-cols-2 gap-4">
                {(['host', 'guest'] as const).map((side) => {
                  const pl = room.players.find((p) => p.side === side);
                  const sc = room.score[side];
                  const t = pl ? getTeamById(pl.teamId) : null;
                  return (
                    <div
                      key={side}
                      className={`p-4 rounded-lg border ${
                        room.status === 'playing' && room.battingSide === side
                          ? 'bg-emerald-950/40 border-emerald-400/50'
                          : 'bg-[#060c16] border-white/10'
                      }`}
                    >
                      <div className="text-xs text-slate-400">
                        {side.toUpperCase()} {mySide === side ? '(You)' : ''}
                      </div>
                      <div className="font-display font-bold text-xl text-white mt-0.5">
                        {pl ? `${pl.name} · ${t?.code}` : 'Waiting for opponent...'}
                      </div>
                      <div className="font-mono-num text-2xl font-bold text-amber-300 mt-2">
                        {sc.runs}/{sc.wickets} <span className="text-xs text-slate-400">({Math.floor(sc.balls / 6)}.{sc.balls % 6})</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Turn Controls */}
              {room.status === 'lobby' && (
                <div className="text-center py-6">
                  {mySide === 'host' ? (
                    <button
                      disabled={room.players.length < 2}
                      onClick={() => send({ type: 'start_match' })}
                      className="px-8 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-extrabold text-xl"
                    >
                      {room.players.length < 2 ? 'WAITING FOR OPPONENT...' : 'START ONLINE MATCH'}
                    </button>
                  ) : (
                    <p className="text-sm text-slate-300">Waiting for host to toss and start match...</p>
                  )}
                </div>
              )}

              {room.status === 'playing' && (
                <div className="p-4 rounded-lg bg-[#060c16] border border-white/10 space-y-4">
                  {isMyTurnToBowl ? (
                    <>
                      <div className="text-xs font-semibold text-amber-300">
                        {room.pendingDelivery ? 'Waiting for batter to play shot...' : 'Your Turn to Bowl'}
                      </div>
                      {!room.pendingDelivery && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={deliveryType}
                            onChange={(e) => setDeliveryType(e.target.value)}
                            className="px-3 py-2 rounded bg-[#0b1322] border border-white/15 text-xs text-white"
                          >
                            {['Good Length', 'Yorker', 'Bouncer', 'Outswinger', 'Inswinger', 'Leg-Spin'].map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                          <button
                            onClick={() =>
                              send({
                                type: 'bowl_delivery',
                                deliveryType,
                                line: (Math.random() - 0.5) * 0.9,
                                length: Math.random() * 0.8,
                                speed: 132 + Math.round(Math.random() * 14),
                              })
                            }
                            className="px-6 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-lg"
                          >
                            BOWL DELIVERY
                          </button>
                        </div>
                      )}
                    </>
                  ) : isMyTurnToBat ? (
                    <>
                      <div className="text-xs font-semibold text-emerald-300">
                        {room.pendingDelivery
                          ? `Incoming ${room.pendingDelivery.deliveryType} (${room.pendingDelivery.speed} km/h)! Pick your shot:`
                          : 'Waiting for bowler to deliver...'}
                      </div>
                      {room.pendingDelivery && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(['DRIVE', 'LOFT', 'PUSH', 'DEFEND'] as const).map((st) => (
                            <button
                              key={st}
                              onClick={() =>
                                send({
                                  type: 'play_shot',
                                  shotType: st,
                                  timingQuality: 0.45 + Math.random() * 0.5,
                                  direction: (Math.random() - 0.5) * 180,
                                })
                              }
                              className={`py-2.5 rounded-lg font-display font-bold text-lg border ${
                                st === 'LOFT'
                                  ? 'bg-amber-400 text-slate-950 border-amber-200'
                                  : st === 'DRIVE'
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                    : 'bg-slate-800 text-white border-white/20'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              )}

              {room.status === 'finished' && (
                <div className="p-5 rounded-lg bg-amber-950/40 border border-amber-400/50 text-center">
                  <div className="font-display font-extrabold text-3xl text-amber-300">
                    {room.winnerSide === 'draw' ? 'MATCH TIED!' : `${room.winnerSide?.toUpperCase()} WINS!`}
                  </div>
                </div>
              )}

              {/* Ball-by-Ball Live Feed */}
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {room.events.slice().reverse().map((ev) => (
                  <div key={ev.seq} className="flex items-center gap-3 text-xs bg-[#060c16] px-3 py-1.5 rounded border border-white/5">
                    <span className="font-mono-num text-slate-400">{ev.over}.{ev.ball}</span>
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono-num font-bold ${ev.label === 'W' ? 'bg-red-600 text-white' : ev.label === '6' ? 'bg-amber-400 text-slate-950' : ev.label === '4' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-200'}`}>
                      {ev.label}
                    </span>
                    <span className="text-slate-200">{ev.commentary}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Room Chat */}
            <div className="rounded-xl bg-[#0b1322] border border-white/10 p-5 flex flex-col h-[440px]">
              <h3 className="font-display font-bold text-xl text-white mb-3">Match Chat</h3>
              <div className="flex-1 overflow-y-auto space-y-2 mb-3 text-xs">
                {room.chat.map((c) => (
                  <div key={c.id} className="bg-[#060c16] rounded p-2 border border-white/5">
                    <span className="font-semibold text-amber-300">{c.sender}: </span>
                    <span className="text-slate-200">{c.text}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  send({ type: 'chat_message', text: chatText });
                  setChatText('');
                }}
                className="flex gap-2"
              >
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Message opponent..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#060c16] border border-white/15 text-xs text-white"
                />
                <button type="submit" className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-950">
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
