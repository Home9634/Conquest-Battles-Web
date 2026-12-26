import {
  ALL_CITY_COLOURS,
  ALL_RELIC_IDS,
  ALL_TOWER_IDS,
  CITIES,
  RELICS,
  TOWERS,
} from '@conquest/shared';
import { Countdown } from '../components/Countdown';
import { useGame } from '../context/GameContext';

export function DraftPage() {
  const { draft, notice, clearNotice, emitAck } = useGame();
  if (!draft) return null;

  const { stage, config, deadlineAt, towerPickTurnUserId, you, opponent } = draft;
  const isMyTowerTurn = towerPickTurnUserId === you.userId;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-4 max-w-5xl mx-auto space-y-4">
      <header className="flex items-center justify-between border-b border-neutral-800 pb-3 text-sm">
        <div>
          <span className="font-semibold">Draft Phase</span>
          <span className="text-neutral-400 ml-2">({stage.toUpperCase()})</span>
        </div>
        <div className="text-neutral-300">
          Time left: <Countdown deadlineAt={deadlineAt} />
        </div>
      </header>

      {notice && (
        <div className="flex items-center justify-between border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm">
          <span>{notice}</span>
          <button onClick={clearNotice} className="text-xs text-neutral-400 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Current selections summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <div className="border border-neutral-800 bg-neutral-900 p-3 space-y-1">
          <div className="font-medium">
            You ({you.username})
            {stage === 'cities' && you.citiesReady ? ' [READY]' : ''}
            {stage === 'relics' && you.relicsReady ? ' [READY]' : ''}
          </div>
          <div className="text-xs text-neutral-400">
            Cities ({you.cities.length}/{config.citiesLimit}): {you.cities.join(', ') || 'none'}
          </div>
          <div className="text-xs text-neutral-400">
            Towers ({you.towers.length}/{config.towersLimit}): {you.towers.join(', ') || 'none'}
          </div>
          <div className="text-xs text-neutral-400">
            Relics ({you.relics.length}/{config.relicsLimit}): {you.relics.join(', ') || 'none'}
          </div>
        </div>

        <div className="border border-neutral-800 bg-neutral-900 p-3 space-y-1">
          <div className="font-medium">
            Opponent ({opponent.username})
            {stage === 'cities' && opponent.citiesReady ? ' [READY]' : ''}
            {stage === 'relics' && opponent.relicsReady ? ' [READY]' : ''}
          </div>
          <div className="text-xs text-neutral-400">
            Cities ({opponent.cities.length}/{config.citiesLimit}): {opponent.cities.join(', ') || 'none'}
          </div>
          <div className="text-xs text-neutral-400">
            Towers ({opponent.towers.length}/{config.towersLimit}): {opponent.towers.join(', ') || 'none'}
          </div>
          <div className="text-xs text-neutral-400">
            Relics ({opponent.relics.length}/{config.relicsLimit}): {opponent.relics.join(', ') || 'none'}
          </div>
        </div>
      </div>

      {/* Stage 1: Cities */}
      {stage === 'cities' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Select {config.citiesLimit} Cities</h2>
            <div className="flex gap-2 text-xs">
              <button
                onClick={() => emitAck('draft:random_cities')}
                className="px-3 py-1 border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 cursor-pointer"
              >
                Random Fill
              </button>
              <button
                disabled={you.cities.length !== config.citiesLimit}
                onClick={() => emitAck('draft:ready_cities')}
                className="px-3 py-1 border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                {you.citiesReady ? 'Unready' : 'Ready'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {ALL_CITY_COLOURS.map((colour) => {
              const city = CITIES[colour];
              const selected = you.cities.includes(colour);
              return (
                <button
                  key={colour}
                  onClick={() => emitAck('draft:toggle_city', { colour })}
                  className={`p-3 text-left border cursor-pointer ${
                    selected
                      ? 'border-neutral-300 bg-neutral-800'
                      : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="font-medium text-sm">{city.name}</div>
                  <div className="text-xs text-neutral-400 mt-1">
                    {city.baseHealth} HP / ${city.baseIncome}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Stage 2: Towers */}
      {stage === 'towers' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span>
              {isMyTowerTurn ? (
                <strong>Your turn to pick a tower</strong>
              ) : (
                <span className="text-neutral-400">Waiting for {opponent.username} to pick...</span>
              )}
            </span>
            {isMyTowerTurn && (
              <button
                onClick={() => emitAck('draft:random_tower')}
                className="px-3 py-1 text-xs border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 cursor-pointer"
              >
                Random Pick
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {ALL_TOWER_IDS.map((towerId) => {
              const t = TOWERS[towerId];
              const picked = you.towers.includes(towerId);
              return (
                <button
                  key={towerId}
                  disabled={!isMyTowerTurn || picked}
                  onClick={() => emitAck('draft:pick_tower', { towerId })}
                  className={`p-3 text-left border cursor-pointer disabled:cursor-default ${
                    picked
                      ? 'border-neutral-400 bg-neutral-800 opacity-60'
                      : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800/70 disabled:opacity-50'
                  }`}
                >
                  <div className="flex justify-between text-sm font-medium">
                    <span>{t.name}</span>
                    <span>${t.cost}</span>
                  </div>
                  <div className="text-xs text-neutral-400 uppercase mt-0.5">{t.category}</div>
                  <div className="text-xs text-neutral-300 mt-1">{t.description}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Stage 3: Relics */}
      {stage === 'relics' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Select {config.relicsLimit} Relics</h2>
            <button
              disabled={you.relics.length !== config.relicsLimit}
              onClick={() => emitAck('draft:ready_relics')}
              className="px-3 py-1 text-xs border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
            >
              {you.relicsReady ? 'Unready' : 'Ready'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_RELIC_IDS.map((relicId) => {
              const r = RELICS[relicId];
              const selected = you.relics.includes(relicId);
              return (
                <button
                  key={relicId}
                  onClick={() => emitAck('draft:toggle_relic', { relicId })}
                  className={`p-3 text-left border cursor-pointer ${
                    selected
                      ? 'border-neutral-300 bg-neutral-800'
                      : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="font-medium text-sm">
                    {r.name} <span className="text-xs text-neutral-400">({r.region})</span>
                  </div>
                  <div className="text-xs text-neutral-300 mt-1">{r.description}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}