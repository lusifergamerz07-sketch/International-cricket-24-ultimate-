import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

interface RoomPlayer {
  id: string;
  name: string;
  teamId: string;
  side: 'host' | 'guest';
  connected: boolean;
  ready: boolean;
}

interface BallEvent {
  seq: number;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  isWicket: boolean;
  isExtra: boolean;
  shotType?: string;
  deliveryType?: string;
  label: string;
  commentary: string;
  timestamp: number;
}

interface RoomState {
  code: string;
  format: 'T20' | 'ODI' | 'TEST';
  oversLimit: number;
  createdAt: number;
  status: 'lobby' | 'playing' | 'finished';
  players: RoomPlayer[];
  battingSide: 'host' | 'guest';
  tossWinner: 'host' | 'guest' | null;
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
  events: BallEvent[];
  seq: number;
  chat: Array<{ id: string; sender: string; text: string; timestamp: number }>;
  winnerSide: 'host' | 'guest' | 'draw' | null;
}

const rooms = new Map<string, RoomState>();
const clientMeta = new Map<WebSocket, { roomCode: string | null; playerId: string }>();

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateCode() : code;
}

function broadcast(roomCode: string, payload: unknown) {
  const data = JSON.stringify(payload);
  for (const [ws, meta] of clientMeta.entries()) {
    if (meta.roomCode === roomCode && ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  }
}

function sanitizeRoom(room: RoomState) {
  return {
    code: room.code,
    format: room.format,
    oversLimit: room.oversLimit,
    createdAt: room.createdAt,
    status: room.status,
    players: room.players,
    battingSide: room.battingSide,
    tossWinner: room.tossWinner,
    innings: room.innings,
    score: room.score,
    pendingDelivery: room.pendingDelivery,
    events: room.events.slice(-24),
    seq: room.seq,
    chat: room.chat.slice(-20),
    winnerSide: room.winnerSide,
  };
}

function pruneEmptyRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const anyConnected = room.players.some((p) => p.connected);
    if (!anyConnected && now - room.createdAt > 10 * 60 * 1000) {
      rooms.delete(code);
    }
  }
}

setInterval(pruneEmptyRooms, 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.status === 'lobby' && r.players.length < 2)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12)
      .map((r) => ({
        code: r.code,
        format: r.format,
        oversLimit: r.oversLimit,
        hostName: r.players.find((p) => p.side === 'host')?.name ?? 'Host',
        hostTeam: r.players.find((p) => p.side === 'host')?.teamId ?? 'ind',
        playersCount: r.players.length,
        createdAt: r.createdAt,
      }));
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
    clientMeta.set(ws, { roomCode: null, playerId });
    ws.send(JSON.stringify({ type: 'welcome', playerId }));

    ws.on('message', (raw) => {
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const meta = clientMeta.get(ws);
      if (!meta) return;

      if (msg.type === 'create_room') {
        const code = generateCode();
        const format: 'T20' | 'ODI' | 'TEST' =
          msg.format === 'ODI' || msg.format === 'TEST' ? msg.format : 'T20';
        const oversLimit =
          format === 'T20'
            ? Math.min(20, Math.max(1, Number(msg.oversLimit) || 2))
            : format === 'ODI'
              ? Math.min(50, Math.max(2, Number(msg.oversLimit) || 5))
              : 10;

        const room: RoomState = {
          code,
          format,
          oversLimit,
          createdAt: Date.now(),
          status: 'lobby',
          players: [
            {
              id: meta.playerId,
              name: String(msg.name || 'Captain').slice(0, 22),
              teamId: String(msg.teamId || 'ind'),
              side: 'host',
              connected: true,
              ready: true,
            },
          ],
          battingSide: 'host',
          tossWinner: null,
          innings: 1,
          score: {
            host: { runs: 0, wickets: 0, balls: 0 },
            guest: { runs: 0, wickets: 0, balls: 0 },
          },
          pendingDelivery: null,
          events: [],
          seq: 0,
          chat: [],
          winnerSide: null,
        };
        rooms.set(code, room);
        meta.roomCode = code;
        ws.send(JSON.stringify({ type: 'room_joined', side: 'host', room: sanitizeRoom(room) }));
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'Room not found.' }));
          return;
        }
        const existing = room.players.find((p) => p.id === meta.playerId);
        if (existing) {
          existing.connected = true;
          meta.roomCode = code;
          ws.send(JSON.stringify({ type: 'room_joined', side: existing.side, room: sanitizeRoom(room) }));
          broadcast(code, { type: 'room_state', room: sanitizeRoom(room) });
          return;
        }
        if (room.players.length >= 2) {
          ws.send(JSON.stringify({ type: 'error', message: 'Room is full.' }));
          return;
        }
        room.players.push({
          id: meta.playerId,
          name: String(msg.name || 'Challenger').slice(0, 22),
          teamId: String(msg.teamId || 'pak'),
          side: 'guest',
          connected: true,
          ready: true,
        });
        meta.roomCode = code;
        ws.send(JSON.stringify({ type: 'room_joined', side: 'guest', room: sanitizeRoom(room) }));
        broadcast(code, { type: 'room_state', room: sanitizeRoom(room) });
        return;
      }

      if (msg.type === 'leave_room') {
        if (meta.roomCode) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            room.players = room.players.filter((p) => p.id !== meta.playerId);
            broadcast(meta.roomCode, { type: 'room_state', room: sanitizeRoom(room) });
          }
          meta.roomCode = null;
        }
        return;
      }

      if (!meta.roomCode) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.id === meta.playerId);
      if (!player) return;

      if (msg.type === 'start_match') {
        if (player.side !== 'host' || room.players.length < 2) return;
        const tossWinner: 'host' | 'guest' = Math.random() < 0.5 ? 'host' : 'guest';
        room.tossWinner = tossWinner;
        room.battingSide = tossWinner;
        room.status = 'playing';
        room.innings = 1;
        room.score = {
          host: { runs: 0, wickets: 0, balls: 0 },
          guest: { runs: 0, wickets: 0, balls: 0 },
        };
        room.pendingDelivery = null;
        room.events = [];
        room.seq = 0;
        room.winnerSide = null;
        broadcast(room.code, {
          type: 'match_started',
          tossWinner,
          room: sanitizeRoom(room),
        });
        return;
      }

      if (msg.type === 'bowl_delivery') {
        if (room.status !== 'playing') return;
        const bowlingSide: 'host' | 'guest' = room.battingSide === 'host' ? 'guest' : 'host';
        if (player.side !== bowlingSide || room.pendingDelivery) return;
        room.seq += 1;
        room.pendingDelivery = {
          deliveryType: String(msg.deliveryType || 'Good Length'),
          line: Math.max(-1, Math.min(1, Number(msg.line) || 0)),
          length: Math.max(0, Math.min(1, Number(msg.length) || 0.5)),
          speed: Math.max(80, Math.min(155, Number(msg.speed) || 138)),
          seq: room.seq,
        };
        broadcast(room.code, {
          type: 'delivery_bowled',
          delivery: room.pendingDelivery,
          room: sanitizeRoom(room),
        });
        return;
      }

      if (msg.type === 'play_shot') {
        if (room.status !== 'playing') return;
        if (player.side !== room.battingSide || !room.pendingDelivery) return;

        const delivery = room.pendingDelivery;
        room.pendingDelivery = null;
        const battingScore = room.score[room.battingSide];
        const shotType = String(msg.shotType || 'DRIVE');
        const timingQuality = Math.max(0, Math.min(1, Number(msg.timingQuality) || 0.5));
        const direction = Number(msg.direction) || 0;

        // Server-authoritative outcome calculation
        let runs = 0;
        let isWicket = false;
        let label = '•';
        let commentary = 'Dot ball, tight bowling.';

        const linePenalty = Math.abs(delivery.line) < 0.25 ? 0.08 : 0;
        const edgeRoll = Math.random();

        if (shotType === 'LOFT') {
          if (timingQuality > 0.78 && edgeRoll > 0.16) {
            runs = 6;
            label = '6';
            commentary = 'Massive SIX! Launched high over the ropes!';
          } else if (timingQuality > 0.55 && edgeRoll > 0.28) {
            runs = 4;
            label = '4';
            commentary = 'Crunched to the boundary for FOUR!';
          } else if (timingQuality < 0.28 || edgeRoll < 0.18 + linePenalty) {
            isWicket = true;
            label = 'W';
            commentary = 'OUT! Caught in the deep going for the big hit!';
          } else {
            runs = Math.random() < 0.5 ? 1 : 2;
            label = String(runs);
            commentary = `Taken safely for ${runs}.`;
          }
        } else if (shotType === 'DRIVE') {
          if (timingQuality > 0.72 && edgeRoll > 0.12) {
            runs = 4;
            label = '4';
            commentary = 'Sublime drive racing to the fence for FOUR!';
          } else if (timingQuality > 0.42 && edgeRoll > 0.09) {
            runs = Math.random() < 0.35 ? 2 : 1;
            label = String(runs);
            commentary = `Punched through the gap for ${runs}.`;
          } else if (timingQuality < 0.2 && edgeRoll < 0.22 + linePenalty) {
            isWicket = true;
            label = 'W';
            commentary = 'OUT! Bowled through the gate!';
          } else {
            runs = 0;
            label = '•';
            commentary = 'Crisp drive straight to the fielder.';
          }
        } else if (shotType === 'PUSH') {
          if (timingQuality > 0.35 && edgeRoll > 0.05) {
            runs = timingQuality > 0.75 ? 2 : 1;
            label = String(runs);
            commentary = `Soft hands push, smart ${runs} taken.`;
          } else if (timingQuality < 0.15 && edgeRoll < 0.12) {
            isWicket = true;
            label = 'W';
            commentary = 'OUT! Edged behind to the keeper!';
          } else {
            runs = 0;
            label = '•';
            commentary = 'Tapped quietly into the infield.';
          }
        } else {
          // DEFEND
          if (timingQuality < 0.12 && edgeRoll < 0.1) {
            isWicket = true;
            label = 'W';
            commentary = 'OUT! Trapped LBW on the crease!';
          } else {
            runs = 0;
            label = '•';
            commentary = 'Solid defensive block.';
          }
        }

        battingScore.balls += 1;
        if (isWicket) {
          battingScore.wickets += 1;
        } else {
          battingScore.runs += runs;
        }

        const event: BallEvent = {
          seq: delivery.seq,
          innings: room.innings,
          over: Math.floor((battingScore.balls - 1) / 6),
          ball: ((battingScore.balls - 1) % 6) + 1,
          runs,
          isWicket,
          isExtra: false,
          shotType,
          deliveryType: delivery.deliveryType,
          label,
          commentary,
          timestamp: Date.now(),
        };
        room.events.push(event);

        const maxBalls = room.oversLimit * 6;
        const firstSide: 'host' | 'guest' = room.tossWinner ?? 'host';
        const secondSide: 'host' | 'guest' = firstSide === 'host' ? 'guest' : 'host';
        const inningsDone = battingScore.balls >= maxBalls || battingScore.wickets >= 5;

        if (room.innings === 1 && inningsDone) {
          room.innings = 2;
          room.battingSide = secondSide;
        } else if (room.innings === 2) {
          const target = room.score[firstSide].runs + 1;
          if (battingScore.runs >= target) {
            room.status = 'finished';
            room.winnerSide = secondSide;
          } else if (inningsDone) {
            room.status = 'finished';
            if (battingScore.runs === room.score[firstSide].runs) {
              room.winnerSide = 'draw';
            } else {
              room.winnerSide = firstSide;
            }
          }
        }

        broadcast(room.code, {
          type: 'ball_resolved',
          event,
          direction,
          room: sanitizeRoom(room),
        });
        return;
      }

      if (msg.type === 'chat_message') {
        const text = String(msg.text || '').trim().slice(0, 120);
        if (!text) return;
        const chatItem = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sender: player.name,
          text,
          timestamp: Date.now(),
        };
        room.chat.push(chatItem);
        broadcast(room.code, { type: 'chat_message', item: chatItem });
      }
    });

    ws.on('close', () => {
      const meta = clientMeta.get(ws);
      if (meta?.roomCode) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          const player = room.players.find((p) => p.id === meta.playerId);
          if (player) {
            player.connected = false;
            broadcast(meta.roomCode, { type: 'room_state', room: sanitizeRoom(room) });
          }
        }
      }
      clientMeta.delete(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`International Cricket 24 server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
