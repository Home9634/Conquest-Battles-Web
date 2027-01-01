import { useEffect, useState } from 'react';
import { DEFAULT_MATCH_CONFIG, LobbyPlayer, MatchConfig } from '@conquest/shared';
import { Countdown } from '../components/Countdown';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';
import { API_URL } from '../services/api';

export function LobbyPage() {
  const { user, logout } = useAuth();
  const {
    socketConnected,
    lobbyPlayers,
    incomingChallenge,
    outgoingChallenge,
    notice,
    clearNotice,
    emitAck,
  } = useGame();

  const [challengeTarget, setChallengeTarget] = useState<LobbyPlayer | null>(null);
  const [config, setConfig] = useState<MatchConfig>(DEFAULT_MATCH_CONFIG);

  if (!user) return null;

  const [botModels, setBotModels] = useState<string[]>(['random']);
  const [selectedBot, setSelectedBot] = useState('random');
  const [botGreedy, setBotGreedy] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/bot/models`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.models) && d.models.length > 0) {
          setBotModels(d.models);
          setSelectedBot(d.models[d.models.length - 1]);
        }
      })
      .catch(() => { });
  }, []);

  const otherPlayers = lobbyPlayers.filter((p) => p.userId !== user.id);

  async function sendChallenge() {
    if (!challengeTarget) return;
    const res = await emitAck('challenge:send', {
      targetUserId: challengeTarget.userId,
      config,
    });
    if (res.ok) setChallengeTarget(null);
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-4 max-w-4xl mx-auto space-y-4">
      <header className="flex items-center justify-between border-b border-neutral-800 pb-3">
        <div>
          <h1 className="text-lg font-semibold">Conquest Battles</h1>
          <div className="text-xs text-neutral-400">
            {socketConnected ? 'Online' : 'Disconnected'} | {user.username}
          </div>
        </div>
        <button
          onClick={logout}
          className="px-3 py-1 text-xs border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 cursor-pointer"
        >
          Log out
        </button>
      </header>

      {notice && (
        <div className="flex items-center justify-between border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm">
          <span>{notice}</span>
          <button onClick={clearNotice} className="text-xs text-neutral-400 hover:text-neutral-200 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <section className="grid grid-cols-4 gap-2 text-sm">
        <div className="border border-neutral-800 bg-neutral-900 p-2">
          <div className="text-xs text-neutral-400">Swords</div>
          <div>{user.swords}</div>
        </div>
        <div className="border border-neutral-800 bg-neutral-900 p-2">
          <div className="text-xs text-neutral-400">Sparks</div>
          <div>{user.sparks}</div>
        </div>
        <div className="border border-neutral-800 bg-neutral-900 p-2">
          <div className="text-xs text-neutral-400">Wins</div>
          <div>{user.wins}</div>
        </div>
        <div className="border border-neutral-800 bg-neutral-900 p-2">
          <div className="text-xs text-neutral-400">Losses</div>
          <div>{user.losses}</div>
        </div>
      </section>

      {incomingChallenge && (
        <section className="border border-neutral-700 bg-neutral-900 p-3 space-y-2 text-sm">
          <div className="flex justify-between">
            <strong>Incoming Challenge from {incomingChallenge.fromUsername}</strong>
            <Countdown deadlineAt={incomingChallenge.expiresAt} />
          </div>
          <div className="text-xs text-neutral-400">
            Mode: {incomingChallenge.config.gamemode} | Cities: {incomingChallenge.config.citiesLimit} | Towers:{' '}
            {incomingChallenge.config.towersLimit} | Relics: {incomingChallenge.config.relicsLimit}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => emitAck('challenge:respond', { challengeId: incomingChallenge.id, accept: true })}
              className="px-3 py-1 border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
            >
              Accept
            </button>
            <button
              onClick={() => emitAck('challenge:respond', { challengeId: incomingChallenge.id, accept: false })}
              className="px-3 py-1 border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
            >
              Decline
            </button>
          </div>
        </section>
      )}

      {outgoingChallenge && (
        <section className="border border-neutral-700 bg-neutral-900 p-3 flex items-center justify-between text-sm">
          <div>
            Waiting for <strong>{outgoingChallenge.toUsername}</strong>... (
            <Countdown deadlineAt={outgoingChallenge.expiresAt} />)
          </div>
          <button
            onClick={() => emitAck('challenge:cancel', { challengeId: outgoingChallenge.id })}
            className="px-3 py-1 text-xs border border-neutral-700 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
          >
            Cancel
          </button>
        </section>
      )}

      {challengeTarget && (
        <section className="border border-neutral-700 bg-neutral-900 p-3 space-y-3 text-sm">
          <div className="font-medium">Challenge {challengeTarget.username}</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="block text-xs text-neutral-400">Gamemode</span>
              <select
                value={config.gamemode}
                onChange={(e) => setConfig({ ...config, gamemode: e.target.value as MatchConfig['gamemode'] })}
                className="w-full bg-neutral-950 border border-neutral-700 px-2 py-1"
              >
                <option value="classic">Classic</option>
                <option value="random">Random</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-neutral-400">Cities (1-5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={config.citiesLimit}
                onChange={(e) => setConfig({ ...config, citiesLimit: Number(e.target.value) })}
                className="w-full bg-neutral-950 border border-neutral-700 px-2 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-neutral-400">Towers (1-10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={config.towersLimit}
                onChange={(e) => setConfig({ ...config, towersLimit: Number(e.target.value) })}
                className="w-full bg-neutral-950 border border-neutral-700 px-2 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-neutral-400">Relics (0-6)</span>
              <input
                type="number"
                min={0}
                max={6}
                value={config.relicsLimit}
                onChange={(e) => setConfig({ ...config, relicsLimit: Number(e.target.value) })}
                className="w-full bg-neutral-950 border border-neutral-700 px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-neutral-300 col-span-2 sm:col-span-4">
              <input
                type="checkbox"
                checked={config.allowSellTowers}
                onChange={(e) => setConfig({ ...config, allowSellTowers: e.target.checked })}
              />
              Allow selling towers (Custom rule)
            </label>
          </div>
          <div className="flex gap-2">
            <button
              onClick={sendChallenge}
              className="px-3 py-1 border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
            >
              Send Challenge
            </button>
            <button
              onClick={() => setChallengeTarget(null)}
              className="px-3 py-1 border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      <section className="border border-neutral-800 bg-neutral-900 p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Practice vs Bot:</span>
          <select
            value={selectedBot}
            onChange={(e) => setSelectedBot(e.target.value)}
            className="bg-neutral-950 border border-neutral-700 px-2 py-1 text-xs"
          >
            {botModels.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <label className="text-xs text-neutral-300 flex items-center gap-1">
            <input type="checkbox" checked={botGreedy} onChange={(e) => setBotGreedy(e.target.checked)} />
            Greedy
          </label>
        </div>
        <button
          onClick={() =>
            emitAck('challenge:bot', {
              modelName: selectedBot,
              greedy: botGreedy,
              config: { ...config },
            })
          }
          className="px-3 py-1 text-xs border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
        >
          Fight Bot
        </button>
      </section>

      <section className="border border-neutral-800 bg-neutral-900 p-3 space-y-2">
        <div className="text-sm font-medium">Online Players ({otherPlayers.length})</div>
        {otherPlayers.length === 0 ? (
          <div className="text-xs text-neutral-500">
            No other players online.
          </div>
        ) : (
          <ul className="divide-y divide-neutral-800 text-sm">
            {otherPlayers.map((p) => (
              <li key={p.userId} className="py-2 flex items-center justify-between">
                <span>
                  {p.username}{' '}
                  <span className="text-xs text-neutral-500">({p.inGame ? 'In Game' : 'Idle'})</span>
                </span>
                <button
                  disabled={p.inGame || !!outgoingChallenge}
                  onClick={() => setChallengeTarget(p)}
                  className="px-3 py-1 text-xs border border-neutral-700 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
                >
                  Challenge
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}