import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  AckResponse,
  BattleSyncPayload,
  ClientDraftView,
  LobbyPlayer,
  PendingChallenge,
} from '@conquest/shared';
import { useAuth } from './AuthContext';

interface GameContextValue {
  socketConnected: boolean;
  lobbyPlayers: LobbyPlayer[];
  incomingChallenge: PendingChallenge | null;
  outgoingChallenge: PendingChallenge | null;
  draft: ClientDraftView | null;
  battle: BattleSyncPayload | null;
  notice: string | null;
  clearNotice: () => void;
  emitAck: <T = unknown, R extends AckResponse = AckResponse>(event: string, payload?: T) => Promise<R>;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const { socket, refreshUser } = useAuth();
  const [socketConnected, setSocketConnected] = useState(false);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [incomingChallenge, setIncomingChallenge] = useState<PendingChallenge | null>(null);
  const [outgoingChallenge, setOutgoingChallenge] = useState<PendingChallenge | null>(null);
  const [draft, setDraft] = useState<ClientDraftView | null>(null);
  const [battle, setBattle] = useState<BattleSyncPayload | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!socket) {
      setSocketConnected(false);
      setLobbyPlayers([]);
      setIncomingChallenge(null);
      setOutgoingChallenge(null);
      setDraft(null);
      setBattle(null);
      return;
    }

    const onConnect = () => {
      setSocketConnected(true);
      socket.emit('lobby:sync');
    };
    const onDisconnect = () => setSocketConnected(false);
    const onLobbyPlayers = (players: LobbyPlayer[]) => setLobbyPlayers(players);

    const onChallengeIncoming = (c: PendingChallenge) => setIncomingChallenge(c);
    const onChallengeOutgoing = (c: PendingChallenge | null) => setOutgoingChallenge(c);
    const onChallengeCancelled = ({ challengeId, reason }: { challengeId: string; reason: string }) => {
      setIncomingChallenge((prev) => (prev?.id === challengeId ? null : prev));
      setOutgoingChallenge((prev) => (prev?.id === challengeId ? null : prev));
      if (reason) setNotice(reason);
    };

    const onDraftState = (state: ClientDraftView) => {
      setIncomingChallenge(null);
      setOutgoingChallenge(null);
      setBattle(null);
      setDraft(state);
    };

    const onBattleState = (payload: BattleSyncPayload) => {
      setIncomingChallenge(null);
      setOutgoingChallenge(null);
      setDraft(null);
      setBattle(payload);
      if (payload.view.winnerId) {
        void refreshUser();
      }
    };

    const onRoomClosed = ({ reason }: { reason: string }) => {
      setDraft(null);
      setBattle(null);
      setNotice(reason);
      void refreshUser();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:players', onLobbyPlayers);
    socket.on('challenge:incoming', onChallengeIncoming);
    socket.on('challenge:outgoing', onChallengeOutgoing);
    socket.on('challenge:cancelled', onChallengeCancelled);
    socket.on('draft:state', onDraftState);
    socket.on('battle:state', onBattleState);
    socket.on('room:closed', onRoomClosed);

    socket.connect();

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:players', onLobbyPlayers);
      socket.off('challenge:incoming', onChallengeIncoming);
      socket.off('challenge:outgoing', onChallengeOutgoing);
      socket.off('challenge:cancelled', onChallengeCancelled);
      socket.off('draft:state', onDraftState);
      socket.off('battle:state', onBattleState);
      socket.off('room:closed', onRoomClosed);
    };
  }, [socket, refreshUser]);

  const emitAck = useCallback(
    <T, R extends AckResponse = AckResponse>(event: string, payload?: T): Promise<R> => {
      return new Promise((resolve) => {
        if (!socket || !socket.connected) {
          resolve({ ok: false, error: 'Not connected to server.' } as R);
          return;
        }
        socket.emit(event, payload, (res: R) => {
          if (res && !res.ok && res.error) {
            setNotice(res.error);
          }
          resolve(res ?? ({ ok: true } as R));
        });
      });
    },
    [socket]
  );

  return (
    <GameContext.Provider
      value={{
        socketConnected,
        lobbyPlayers,
        incomingChallenge,
        outgoingChallenge,
        draft,
        battle,
        notice,
        clearNotice: () => setNotice(null),
        emitAck,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}