import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import {
  AckResponse,
  ALL_CITY_COLOURS,
  ALL_RELIC_IDS,
  ALL_TOWER_IDS,
  DEFAULT_MATCH_CONFIG,
  ClientDraftView,
  DraftPlayerPublic,
  DraftStage,
  GameAction,
  GameState,
  LobbyPlayer,
  MatchConfig,
  PendingChallenge,
  PreviewAckResponse,
  RelicId,
  StarterCityColour,
  TowerId,
} from '@conquest/shared';
import { applyGameAction, createGame } from '../engine/actions.js';
import { toPlayerView } from '../engine/sanitize.js';
import { IMatchRepository, IUserRepository } from '../repositories/interfaces.js';
import { previewTowerTargets } from '../engine/preview.js';
import { chooseBotAction } from '../bot/inferClient.js';
import { encodeObservation } from '../bot/observe.js';
import { getLegalActionMask, indexToAction } from '../bot/spec.js';

interface DraftPlayerState extends DraftPlayerPublic { }

interface ActiveRoom {
  id: string;
  config: MatchConfig;
  playerIds: [string, string];
  phase: 'draft' | 'battle';
  draftStage: DraftStage;
  draftPlayers: Record<string, DraftPlayerState>;
  towerPickTurnUserId: string | null;
  deadlineAt: number;
  timer: NodeJS.Timeout | null;
  gameState: GameState | null;
  outcomeSaved: boolean;
  isBotMatch: boolean;
  botModel: string;
  botGreedy: boolean;
}

interface InternalChallenge extends PendingChallenge {
  timeout: NodeJS.Timeout;
}

const CITY_DRAFT_MS = 60_000;
const TOWER_PICK_MS = 30_000;
const RELIC_DRAFT_MS = 45_000;
const BATTLE_TURN_MS = 120_000;
const CHALLENGE_TIMEOUT_MS = 60_000;

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function clampConfig(raw: Partial<MatchConfig>): MatchConfig {
  const merged = { ...DEFAULT_MATCH_CONFIG, ...raw };
  return {
    ...merged,
    gamemode: merged.gamemode === 'random' ? 'random' : 'classic',
    citiesLimit: Math.min(ALL_CITY_COLOURS.length, Math.max(1, Math.floor(merged.citiesLimit))),
    towersLimit: Math.min(ALL_TOWER_IDS.length, Math.max(1, Math.floor(merged.towersLimit))),
    relicsLimit: Math.min(ALL_RELIC_IDS.length, Math.max(0, Math.floor(merged.relicsLimit))),
    allowSellTowers: Boolean(merged.allowSellTowers),
  };
}

export class RoomManager {
  private readonly onlineUsers = new Map<string, { username: string; sockets: Set<string> }>();
  private readonly challenges = new Map<string, InternalChallenge>();
  private readonly rooms = new Map<string, ActiveRoom>();
  private readonly userToRoom = new Map<string, string>();

  constructor(
    private readonly io: Server,
    private readonly userRepo: IUserRepository,
    private readonly matchRepo: IMatchRepository
  ) { }

  registerConnection(socket: Socket): void {
    const { userId, username } = socket.data.user as { userId: string; username: string };

    let entry = this.onlineUsers.get(userId);
    if (!entry) {
      entry = { username, sockets: new Set() };
      this.onlineUsers.set(userId, entry);
    }
    entry.sockets.add(socket.id);
    socket.join(this.userChannel(userId));

    // Resync active room or pending challenge on connect / reconnect
    const existingRoomId = this.userToRoom.get(userId);
    if (existingRoomId) {
      const room = this.rooms.get(existingRoomId);
      if (room) {
        socket.join(this.roomChannel(room.id));
        this.emitRoomStateToUser(room, userId);
      }
    }

    for (const challenge of this.challenges.values()) {
      if (challenge.toUserId === userId) {
        socket.emit('challenge:incoming', this.toPublicChallenge(challenge));
      } else if (challenge.fromUserId === userId) {
        socket.emit('challenge:outgoing', this.toPublicChallenge(challenge));
      }
    }

    this.broadcastLobbyPlayers();
    this.attachSocketHandlers(socket, userId, username);

    socket.on('disconnect', () => {
      const current = this.onlineUsers.get(userId);
      if (!current) return;
      current.sockets.delete(socket.id);
      if (current.sockets.size === 0) {
        this.onlineUsers.delete(userId);
        this.cancelChallengesForUser(userId, 'Player disconnected.');
        this.broadcastLobbyPlayers();
      }
    });
  }

  private userChannel(userId: string): string {
    return `user:${userId}`;
  }

  private roomChannel(roomId: string): string {
    return `room:${roomId}`;
  }

  private toPublicChallenge(c: InternalChallenge): PendingChallenge {
    return {
      id: c.id,
      fromUserId: c.fromUserId,
      fromUsername: c.fromUsername,
      toUserId: c.toUserId,
      toUsername: c.toUsername,
      config: c.config,
      expiresAt: c.expiresAt,
    };
  }

  private broadcastLobbyPlayers(): void {
    const players: LobbyPlayer[] = [];
    for (const [userId, info] of this.onlineUsers.entries()) {
      players.push({
        userId,
        username: info.username,
        inGame: this.userToRoom.has(userId),
      });
    }
    players.sort((a, b) => a.username.localeCompare(b.username));
    this.io.emit('lobby:players', players);
  }

  private attachSocketHandlers(socket: Socket, userId: string, username: string): void {
    socket.on('challenge:send', (payload: { targetUserId: string; config: MatchConfig }, ack?: (res: AckResponse) => void) => {
      const targetId = payload?.targetUserId;
      if (!targetId || targetId === userId) {
        ack?.({ ok: false, error: 'Invalid opponent.' });
        return;
      }
      if (this.userToRoom.has(userId)) {
        ack?.({ ok: false, error: 'You are already in a match.' });
        return;
      }
      if (this.userToRoom.has(targetId)) {
        ack?.({ ok: false, error: 'That player is already in a match.' });
        return;
      }
      const targetOnline = this.onlineUsers.get(targetId);
      if (!targetOnline) {
        ack?.({ ok: false, error: 'Player is offline.' });
        return;
      }

      // Prevent duplicate pending challenges from the same sender
      for (const existing of this.challenges.values()) {
        if (existing.fromUserId === userId) {
          ack?.({ ok: false, error: 'You already have an outgoing challenge.' });
          return;
        }
      }

      const id = crypto.randomUUID();
      const config = clampConfig(payload.config);
      const expiresAt = Date.now() + CHALLENGE_TIMEOUT_MS;

      const timeout = setTimeout(() => {
        this.removeChallenge(id, 'Challenge timed out.');
      }, CHALLENGE_TIMEOUT_MS);

      const challenge: InternalChallenge = {
        id,
        fromUserId: userId,
        fromUsername: username,
        toUserId: targetId,
        toUsername: targetOnline.username,
        config,
        expiresAt,
        timeout,
      };

      this.challenges.set(id, challenge);
      const publicChallenge = this.toPublicChallenge(challenge);
      this.io.to(this.userChannel(targetId)).emit('challenge:incoming', publicChallenge);
      this.io.to(this.userChannel(userId)).emit('challenge:outgoing', publicChallenge);
      ack?.({ ok: true });
    });

    socket.on('challenge:respond', (payload: { challengeId: string; accept: boolean }, ack?: (res: AckResponse) => void) => {
      const challenge = this.challenges.get(payload?.challengeId);
      if (!challenge || challenge.toUserId !== userId) {
        ack?.({ ok: false, error: 'Challenge not found or expired.' });
        return;
      }

      clearTimeout(challenge.timeout);
      this.challenges.delete(challenge.id);

      if (!payload.accept) {
        this.io.to(this.userChannel(challenge.fromUserId)).emit('challenge:cancelled', {
          challengeId: challenge.id,
          reason: `${challenge.toUsername} declined the challenge.`,
        });
        this.io.to(this.userChannel(challenge.toUserId)).emit('challenge:cancelled', {
          challengeId: challenge.id,
          reason: 'Declined.',
        });
        ack?.({ ok: true });
        return;
      }

      if (this.userToRoom.has(challenge.fromUserId) || this.userToRoom.has(challenge.toUserId)) {
        ack?.({ ok: false, error: 'One of the players is already in a game.' });
        return;
      }

      // Clear any other challenges involving these two players
      this.cancelChallengesForUser(challenge.fromUserId, 'Player entered a match.');
      this.cancelChallengesForUser(challenge.toUserId, 'Player entered a match.');

      this.createMatchRoom(challenge);
      ack?.({ ok: true });
    });

    socket.on('challenge:cancel', (payload: { challengeId: string }, ack?: (res: AckResponse) => void) => {
      const challenge = this.challenges.get(payload?.challengeId);
      if (!challenge || challenge.fromUserId !== userId) {
        ack?.({ ok: false, error: 'Challenge not found.' });
        return;
      }
      this.removeChallenge(challenge.id, 'Challenge cancelled.');
      ack?.({ ok: true });
    });

    socket.on(
      'challenge:bot',
      (
        payload: { modelName: string; greedy?: boolean; config: MatchConfig },
        ack?: (res: AckResponse) => void
      ) => {
        if (this.userToRoom.has(userId)) {
          ack?.({ ok: false, error: 'You are already in a match.' });
          return;
        }
        this.cancelChallengesForUser(userId, 'Started a bot match.');
        this.createBotMatchRoom(
          userId,
          username,
          payload?.modelName || 'random',
          Boolean(payload?.greedy),
          clampConfig(payload?.config ?? {})
        );
        ack?.({ ok: true });
      }
    );


    socket.on('lobby:sync', () => {
      this.broadcastLobbyPlayers();
      const existingRoomId = this.userToRoom.get(userId);
      if (existingRoomId) {
        const room = this.rooms.get(existingRoomId);
        if (room) this.emitRoomStateToUser(room, userId);
      }
      for (const challenge of this.challenges.values()) {
        if (challenge.toUserId === userId) {
          socket.emit('challenge:incoming', this.toPublicChallenge(challenge));
        } else if (challenge.fromUserId === userId) {
          socket.emit('challenge:outgoing', this.toPublicChallenge(challenge));
        }
      }
    });

    // --- Draft Handlers ---
    socket.on('draft:toggle_city', (payload: { colour: StarterCityColour }, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'cities') {
        ack?.({ ok: false, error: 'Not in city selection.' });
        return;
      }
      if (!ALL_CITY_COLOURS.includes(payload?.colour)) {
        ack?.({ ok: false, error: 'Invalid city.' });
        return;
      }

      const player = room.draftPlayers[userId];
      player.citiesReady = false;

      const idx = player.cities.indexOf(payload.colour);
      if (idx !== -1) {
        player.cities.splice(idx, 1);
      } else if (player.cities.length < room.config.citiesLimit) {
        player.cities.push(payload.colour);
      } else {
        ack?.({ ok: false, error: `Maximum ${room.config.citiesLimit} cities.` });
        return;
      }

      this.broadcastDraftState(room);
      ack?.({ ok: true });
    });

    socket.on('draft:random_cities', (_payload: unknown, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'cities') {
        ack?.({ ok: false, error: 'Not in city selection.' });
        return;
      }
      const player = room.draftPlayers[userId];
      this.fillRandomCities(player, room.config.citiesLimit);
      this.broadcastDraftState(room);
      ack?.({ ok: true });
    });

    socket.on('draft:ready_cities', (_payload: unknown, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'cities') {
        ack?.({ ok: false, error: 'Not in city selection.' });
        return;
      }
      const player = room.draftPlayers[userId];
      if (player.cities.length !== room.config.citiesLimit) {
        ack?.({ ok: false, error: `Select ${room.config.citiesLimit} cities first.` });
        return;
      }
      player.citiesReady = !player.citiesReady;

      const [p1, p2] = room.playerIds;
      if (room.draftPlayers[p1].citiesReady && room.draftPlayers[p2].citiesReady) {
        this.startTowerDraft(room);
      } else {
        this.broadcastDraftState(room);
      }
      ack?.({ ok: true });
    });

    socket.on('draft:pick_tower', (payload: { towerId: TowerId }, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'towers') {
        ack?.({ ok: false, error: 'Not in tower draft.' });
        return;
      }
      if (room.towerPickTurnUserId !== userId) {
        ack?.({ ok: false, error: 'Not your turn to pick a tower.' });
        return;
      }
      if (!ALL_TOWER_IDS.includes(payload?.towerId)) {
        ack?.({ ok: false, error: 'Invalid tower.' });
        return;
      }

      const player = room.draftPlayers[userId];
      if (player.towers.includes(payload.towerId)) {
        ack?.({ ok: false, error: 'You already drafted that tower.' });
        return;
      }

      player.towers.push(payload.towerId);
      this.advanceTowerDraft(room);
      ack?.({ ok: true });
    });

    socket.on('draft:random_tower', (_payload: unknown, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'towers') {
        ack?.({ ok: false, error: 'Not in tower draft.' });
        return;
      }
      if (room.towerPickTurnUserId !== userId) {
        ack?.({ ok: false, error: 'Not your turn to pick a tower.' });
        return;
      }
      this.autoPickNextTower(room);
      ack?.({ ok: true });
    });

    socket.on('draft:toggle_relic', (payload: { relicId: RelicId }, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'relics') {
        ack?.({ ok: false, error: 'Not in relic selection.' });
        return;
      }
      if (!ALL_RELIC_IDS.includes(payload?.relicId)) {
        ack?.({ ok: false, error: 'Invalid relic.' });
        return;
      }

      const player = room.draftPlayers[userId];
      player.relicsReady = false;

      const idx = player.relics.indexOf(payload.relicId);
      if (idx !== -1) {
        player.relics.splice(idx, 1);
      } else if (player.relics.length < room.config.relicsLimit) {
        player.relics.push(payload.relicId);
      } else {
        ack?.({ ok: false, error: `Maximum ${room.config.relicsLimit} relics.` });
        return;
      }

      this.broadcastDraftState(room);
      ack?.({ ok: true });
    });

    socket.on('draft:ready_relics', (_payload: unknown, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'draft' || room.draftStage !== 'relics') {
        ack?.({ ok: false, error: 'Not in relic selection.' });
        return;
      }
      const player = room.draftPlayers[userId];
      if (player.relics.length !== room.config.relicsLimit) {
        ack?.({ ok: false, error: `Select ${room.config.relicsLimit} relics first.` });
        return;
      }
      player.relicsReady = !player.relicsReady;

      const [p1, p2] = room.playerIds;
      if (room.draftPlayers[p1].relicsReady && room.draftPlayers[p2].relicsReady) {
        this.startBattle(room);
      } else {
        this.broadcastDraftState(room);
      }
      ack?.({ ok: true });
    });

    // --- Battle Handlers ---

    socket.on(
      'battle:preview',
      (payload: { towerInstanceId: string }, ack?: (res: PreviewAckResponse) => void) => {
        const room = this.getRoomForUser(userId);
        if (!room || room.phase !== 'battle' || !room.gameState) {
          ack?.({ ok: false, error: 'Not in an active battle.' });
          return;
        }
        const previews = previewTowerTargets(room.gameState, userId, payload?.towerInstanceId);
        ack?.({ ok: true, previews });
      }
    );

    socket.on('battle:action', (action: GameAction, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room || room.phase !== 'battle' || !room.gameState) {
        ack?.({ ok: false, error: 'Not in an active battle.' });
        return;
      }

      const prevTurnPlayer = room.gameState.turnPlayerId;
      const prevDay = room.gameState.day;
      const res = applyGameAction(room.gameState, userId, action);
      if (!res.ok) {
        ack?.(res);
        return;
      }

      if (room.gameState.winnerId) {
        this.clearRoomTimer(room);
        void this.persistMatchOutcome(room);
      } else if (
        room.gameState.turnPlayerId !== prevTurnPlayer ||
        room.gameState.day !== prevDay ||
        action.type === 'END_TURN'
      ) {
        this.scheduleBattleTurnTimer(room);
      }

      this.broadcastBattleState(room);
      if (room.isBotMatch && room.gameState.turnPlayerId === 'bot') {
        void this.runBotBattleTurn(room);
      }
      ack?.({ ok: true });
    });

    socket.on('room:leave', (_payload: unknown, ack?: (res: AckResponse) => void) => {
      const room = this.getRoomForUser(userId);
      if (!room) {
        ack?.({ ok: true });
        return;
      }
      if (room.phase === 'battle' && room.gameState && !room.gameState.winnerId) {
        ack?.({ ok: false, error: 'Resign before leaving an active match.' });
        return;
      }
      this.cleanupRoom(room, 'Player left the room.');
      ack?.({ ok: true });
    });
  }

  private removeChallenge(challengeId: string, reason: string): void {
    const challenge = this.challenges.get(challengeId);
    if (!challenge) return;
    clearTimeout(challenge.timeout);
    this.challenges.delete(challengeId);

    this.io.to(this.userChannel(challenge.fromUserId)).emit('challenge:cancelled', { challengeId, reason });
    this.io.to(this.userChannel(challenge.toUserId)).emit('challenge:cancelled', { challengeId, reason });
  }

  private cancelChallengesForUser(userId: string, reason: string): void {
    for (const challenge of Array.from(this.challenges.values())) {
      if (challenge.fromUserId === userId || challenge.toUserId === userId) {
        this.removeChallenge(challenge.id, reason);
      }
    }
  }

  private getRoomForUser(userId: string): ActiveRoom | undefined {
    const roomId = this.userToRoom.get(userId);
    return roomId ? this.rooms.get(roomId) : undefined;
  }

  private clearRoomTimer(room: ActiveRoom): void {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }

  private createMatchRoom(challenge: InternalChallenge): void {
    const roomId = crypto.randomUUID();
    const playerIds: [string, string] = [challenge.fromUserId, challenge.toUserId];

    const room: ActiveRoom = {
      id: roomId,
      config: challenge.config,
      playerIds,
      phase: 'draft',
      draftStage: 'cities',
      draftPlayers: {
        [challenge.fromUserId]: {
          userId: challenge.fromUserId,
          username: challenge.fromUsername,
          cities: [],
          citiesReady: false,
          towers: [],
          relics: [],
          relicsReady: false,
        },
        [challenge.toUserId]: {
          userId: challenge.toUserId,
          username: challenge.toUsername,
          cities: [],
          citiesReady: false,
          towers: [],
          relics: [],
          relicsReady: false,
        },
      },
      towerPickTurnUserId: null,
      deadlineAt: Date.now() + CITY_DRAFT_MS,
      timer: null,
      gameState: null,
      outcomeSaved: false,
      isBotMatch: false,
      botModel: 'random',
      botGreedy: false
    };

    this.rooms.set(roomId, room);
    this.userToRoom.set(playerIds[0], roomId);
    this.userToRoom.set(playerIds[1], roomId);

    this.io.in(this.userChannel(playerIds[0])).socketsJoin(this.roomChannel(roomId));
    this.io.in(this.userChannel(playerIds[1])).socketsJoin(this.roomChannel(roomId));
    this.broadcastLobbyPlayers();

    if (room.config.gamemode === 'random') {
      for (const pid of playerIds) {
        const dp = room.draftPlayers[pid];
        this.fillRandomCities(dp, room.config.citiesLimit);
        this.fillRandomTowers(dp, room.config.towersLimit);
        this.fillRandomRelics(dp, room.config.relicsLimit);
      }
      this.startBattle(room);
      return;
    }

    this.startCityDraft(room);
  }

  private createBotMatchRoom(
    userId: string,
    username: string,
    botModel: string,
    botGreedy: boolean,
    config: MatchConfig
  ): void {
    const roomId = crypto.randomUUID();
    const botId = 'bot';
    const room: ActiveRoom = {
      id: roomId,
      config,
      playerIds: [userId, botId],
      isBotMatch: true,
      botModel,
      botGreedy,
      phase: 'draft',
      draftStage: 'cities',
      draftPlayers: {
        [userId]: {
          userId,
          username,
          cities: [],
          citiesReady: false,
          towers: [],
          relics: [],
          relicsReady: false,
        },
        [botId]: {
          userId: botId,
          username: `Bot (${botModel})`,
          cities: [],
          citiesReady: true,
          towers: [],
          relics: [],
          relicsReady: true,
        },
      },
      towerPickTurnUserId: null,
      deadlineAt: Date.now() + CITY_DRAFT_MS,
      timer: null,
      gameState: null,
      outcomeSaved: false,
    };

    this.rooms.set(roomId, room);
    this.userToRoom.set(userId, roomId); // Do NOT put 'bot' in userToRoom
    this.io.in(this.userChannel(userId)).socketsJoin(this.roomChannel(roomId));
    this.broadcastLobbyPlayers();

    const botDraft = room.draftPlayers[botId];
    this.fillRandomCities(botDraft, config.citiesLimit);
    this.fillRandomRelics(botDraft, config.relicsLimit);

    if (config.gamemode === 'random') {
      const human = room.draftPlayers[userId];
      this.fillRandomCities(human, config.citiesLimit);
      this.fillRandomTowers(human, config.towersLimit);
      this.fillRandomRelics(human, config.relicsLimit);
      this.fillRandomTowers(botDraft, config.towersLimit);
      this.startBattle(room);
      return;
    }

    this.startCityDraft(room);
  }

  private fillRandomCities(player: DraftPlayerState, limit: number): void {
    const remaining = ALL_CITY_COLOURS.filter((c) => !player.cities.includes(c));
    while (player.cities.length < limit && remaining.length > 0) {
      const picked = pickRandom(remaining);
      remaining.splice(remaining.indexOf(picked), 1);
      player.cities.push(picked);
    }
  }

  private fillRandomTowers(player: DraftPlayerState, limit: number): void {
    const remaining = ALL_TOWER_IDS.filter((t) => !player.towers.includes(t));
    while (player.towers.length < limit && remaining.length > 0) {
      const picked = pickRandom(remaining);
      remaining.splice(remaining.indexOf(picked), 1);
      player.towers.push(picked);
    }
  }

  private fillRandomRelics(player: DraftPlayerState, limit: number): void {
    const remaining = ALL_RELIC_IDS.filter((r) => !player.relics.includes(r));
    while (player.relics.length < limit && remaining.length > 0) {
      const picked = pickRandom(remaining);
      remaining.splice(remaining.indexOf(picked), 1);
      player.relics.push(picked);
    }
  }

  private startCityDraft(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    room.draftStage = 'cities';
    room.deadlineAt = Date.now() + CITY_DRAFT_MS;
    room.timer = setTimeout(() => {
      for (const pid of room.playerIds) {
        this.fillRandomCities(room.draftPlayers[pid], room.config.citiesLimit);
      }
      this.startTowerDraft(room);
    }, CITY_DRAFT_MS);
    this.broadcastDraftState(room);
  }

  private startTowerDraft(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    room.draftStage = 'towers';
    room.towerPickTurnUserId = pickRandom(room.playerIds);
    this.scheduleTowerPickTimer(room);
    this.broadcastDraftState(room);
  }

  private scheduleTowerPickTimer(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    let timer = TOWER_PICK_MS;
    if (room.isBotMatch && room.towerPickTurnUserId === 'bot') {
      timer = 300;
    }
    room.deadlineAt = Date.now() + TOWER_PICK_MS;
    room.timer = setTimeout(() => {
      this.autoPickNextTower(room);
    }, timer);
  }

  private autoPickNextTower(room: ActiveRoom): void {
    if (!room.towerPickTurnUserId) return;
    const player = room.draftPlayers[room.towerPickTurnUserId];
    const available = ALL_TOWER_IDS.filter((t) => !player.towers.includes(t));
    if (available.length > 0 && player.towers.length < room.config.towersLimit) {
      player.towers.push(pickRandom(available));
    }
    this.advanceTowerDraft(room);
  }

  private advanceTowerDraft(room: ActiveRoom): void {
    const [p1Id, p2Id] = room.playerIds;
    const p1 = room.draftPlayers[p1Id];
    const p2 = room.draftPlayers[p2Id];

    if (p1.towers.length >= room.config.towersLimit && p2.towers.length >= room.config.towersLimit) {
      if (room.config.relicsLimit === 0) {
        this.startBattle(room);
      } else {
        this.startRelicDraft(room);
      }
      return;
    }

    const otherId = room.towerPickTurnUserId === p1Id ? p2Id : p1Id;
    if (room.draftPlayers[otherId].towers.length < room.config.towersLimit) {
      room.towerPickTurnUserId = otherId;
    }

    this.scheduleTowerPickTimer(room);
    this.broadcastDraftState(room);
  }

  private startRelicDraft(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    room.draftStage = 'relics';
    room.towerPickTurnUserId = null;
    room.deadlineAt = Date.now() + RELIC_DRAFT_MS;
    room.timer = setTimeout(() => {
      for (const pid of room.playerIds) {
        this.fillRandomRelics(room.draftPlayers[pid], room.config.relicsLimit);
      }
      this.startBattle(room);
    }, RELIC_DRAFT_MS);
    this.broadcastDraftState(room);
  }

  private async runBotBattleTurn(room: ActiveRoom): Promise<void> {
    console.log("Running Bot Battle Turn");
    this.clearRoomTimer(room);
    while (
      this.rooms.has(room.id) &&
      room.phase === 'battle' &&
      room.gameState &&
      !room.gameState.winnerId &&
      room.gameState.turnPlayerId === 'bot'
    ) {
      const view = toPlayerView(room.gameState, 'bot');
      const obs = encodeObservation(view);
      const mask = getLegalActionMask(view);
      console.log("Choosing Action")
      const idx = await chooseBotAction(room.botModel, obs, mask, room.botGreedy);
      const action = indexToAction(idx, view) ?? { type: 'END_TURN' };
      console.log("Applying Action:", action);
      applyGameAction(room.gameState, 'bot', action);
      this.broadcastBattleState(room);
      await new Promise((r) => setTimeout(r, 450));
    }
    if (this.rooms.has(room.id) && room.gameState && !room.gameState.winnerId) {
      this.scheduleBattleTurnTimer(room);
      this.broadcastBattleState(room);
    }
  }

  private startBattle(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    room.phase = 'battle';
    const [p1Id, p2Id] = room.playerIds;
    const p1 = room.draftPlayers[p1Id];
    const p2 = room.draftPlayers[p2Id];

    room.gameState = createGame(
      room.id,
      { userId: p1.userId, username: p1.username, cities: p1.cities, kitTowers: p1.towers, relics: p1.relics },
      { userId: p2.userId, username: p2.username, cities: p2.cities, kitTowers: p2.towers, relics: p2.relics },
      Math.random,
      room.config
    );

    this.scheduleBattleTurnTimer(room);
    this.broadcastBattleState(room);
    if (room.isBotMatch && room.gameState.turnPlayerId === 'bot') {
      void this.runBotBattleTurn(room);
    }
  }

  private scheduleBattleTurnTimer(room: ActiveRoom): void {
    this.clearRoomTimer(room);
    room.deadlineAt = Date.now() + BATTLE_TURN_MS;
    room.timer = setTimeout(() => {
      if (!room.gameState || room.gameState.winnerId) return;
      applyGameAction(room.gameState, room.gameState.turnPlayerId, { type: 'END_TURN' });
      if (room.gameState.winnerId) {
        void this.persistMatchOutcome(room);
      } else {
        this.scheduleBattleTurnTimer(room);
      }
      this.broadcastBattleState(room);
    }, BATTLE_TURN_MS);
  }

  private async persistMatchOutcome(room: ActiveRoom): Promise<void> {
    if (room.isBotMatch) return;
    if (!room.isBotMatch) return; // Temp disabling of Persist Match Outcome without triggering typescript errors lol
    if (room.outcomeSaved || !room.gameState?.winnerId || !room.gameState.winReason) return;
    room.outcomeSaved = true;

    const winnerId = room.gameState.winnerId;
    const loserId = room.playerIds[0] === winnerId ? room.playerIds[1] : room.playerIds[0];

    try {
      await this.matchRepo.saveMatch({
        id: room.id,
        winnerId,
        loserId,
        days: room.gameState.day,
        reason: room.gameState.winReason,
      });
      // await this.userRepo.recordMatchOutcome(winnerId, loserId, 25, 10);
    } catch (err) {
      console.error('Failed to persist match outcome:', err);
    }
  }

  private cleanupRoom(room: ActiveRoom, reason: string): void {
    this.clearRoomTimer(room);
    this.rooms.delete(room.id);
    for (const pid of room.playerIds) {
      if (pid !== 'bot') {
        this.userToRoom.delete(pid);
      }
    }
    this.io.to(this.roomChannel(room.id)).emit('room:closed', { reason });
    this.io.in(this.roomChannel(room.id)).socketsLeave(this.roomChannel(room.id));
    this.broadcastLobbyPlayers();
  }

  private emitRoomStateToUser(room: ActiveRoom, userId: string): void {
    if (room.phase === 'draft') {
      const oppId = room.playerIds[0] === userId ? room.playerIds[1] : room.playerIds[0];
      const payload: ClientDraftView = {
        roomId: room.id,
        stage: room.draftStage,
        config: room.config,
        deadlineAt: room.deadlineAt,
        towerPickTurnUserId: room.towerPickTurnUserId,
        you: room.draftPlayers[userId],
        opponent: room.draftPlayers[oppId],
      };
      this.io.to(this.userChannel(userId)).emit('draft:state', payload);
    } else if (room.phase === 'battle' && room.gameState) {
      this.io.to(this.userChannel(userId)).emit('battle:state', {
        view: toPlayerView(room.gameState, userId),
        turnDeadlineAt: room.gameState.winnerId ? null : room.deadlineAt,
      });
    }
  }

  private broadcastDraftState(room: ActiveRoom): void {
    for (const pid of room.playerIds) {
      this.emitRoomStateToUser(room, pid);
    }
  }

  private broadcastBattleState(room: ActiveRoom): void {
    for (const pid of room.playerIds) {
      this.emitRoomStateToUser(room, pid);
    }
  }
}