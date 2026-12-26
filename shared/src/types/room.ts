import { ClientGameView, RelicId, StarterCityColour, TargetPreview, TowerId } from './game.js';

export interface LobbyPlayer {
  userId: string;
  username: string;
  inGame: boolean;
}

export type Gamemode = 'classic' | 'random';

export interface MatchConfig {
  gamemode: Gamemode;
  citiesLimit: number;  // 1..5
  towersLimit: number;  // 1..10
  relicsLimit: number;  // 0..6
}

export interface PendingChallenge {
  id: string;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  toUsername: string;
  config: MatchConfig;
  expiresAt: number;
}

export type DraftStage = 'cities' | 'towers' | 'relics';

export interface DraftPlayerPublic {
  userId: string;
  username: string;
  cities: StarterCityColour[];
  citiesReady: boolean;
  towers: TowerId[];
  relics: RelicId[];
  relicsReady: boolean;
}

export interface ClientDraftView {
  roomId: string;
  stage: DraftStage;
  config: MatchConfig;
  deadlineAt: number;
  towerPickTurnUserId: string | null;
  you: DraftPlayerPublic;
  opponent: DraftPlayerPublic;
}

export interface BattleSyncPayload {
  view: ClientGameView;
  turnDeadlineAt: number | null;
}

export interface AckResponse {
  ok: boolean;
  error?: string;
}

export interface PreviewAckResponse extends AckResponse {
  previews?: TargetPreview[];
}