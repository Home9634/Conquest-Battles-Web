import { useEffect, useState } from 'react';
import {
  ALL_CITY_COLOURS,
  ALL_RELIC_IDS,
  ALL_TOWER_IDS,
  CITIES,
  DraftPlayerPublic,
  RELICS,
  TOWERS,
  TowerCategory,
  TowerId,
} from '@conquest/shared';
import { getCitySpriteUrl, getRelicSpriteUrl, TOWER_EMOJIS } from '../assets/gameAssets';
import { Countdown } from '../components/Countdown';
import { CursorTooltip, TooltipData } from '../components/CursorTooltip';
import { SpriteImage } from '../components/SpriteImage';
import { useGame } from '../context/GameContext';

function LoadoutSidebar({
  player,
  label,
  showCities,
  showTowers,
  citiesLimit,
  towersLimit,
  onHover,
}: {
  player: DraftPlayerPublic;
  label: string;
  showCities: boolean;
  showTowers: boolean;
  citiesLimit: number;
  towersLimit: number;
  onHover: (tooltip: TooltipData | null) => void;
}) {
  const lockedCities = showCities ? player.cities : [];
  const totalHp = lockedCities.reduce((sum, c) => sum + CITIES[c].baseHealth, 0);
  const totalIncome = lockedCities.reduce((sum, c) => sum + CITIES[c].baseIncome, 0);

  return (
    <aside className="border border-neutral-800 bg-neutral-900 p-3 flex flex-col gap-3 text-xs min-h-0">
      {/* Player Header */}
      <div className="flex items-center gap-3 border-b border-neutral-800 pb-2.5 shrink-0">
        <div className="w-12 h-12 shrink-0 border border-neutral-700 bg-neutral-950 flex items-center justify-center text-neutral-500 text-[10px]">
          AVATAR
        </div>
        <div className="min-w-0">
          <div className="text-[10px] uppercase text-neutral-400">{label}</div>
          <div className="font-semibold text-sm truncate">{player.username}</div>
        </div>
      </div>

      {/* 2-Column Body: Cities (Left) | Towers (Right) */}
      <div className="flex-1 min-h-0 grid grid-cols-2 gap-2.5">
        {/* Left: Cities + Tabulated Totals */}
        <div className="flex flex-col gap-2 min-h-0">
          <div className="text-[15px] font-medium text-neutral-400">Cities</div>
          <div className="min-h-0 overflow-y-auto space-y-1.5">
            {Array.from({ length: citiesLimit }).map((_, idx) => {
              const colour = showCities ? player.cities[idx] : undefined;
              const city = colour ? CITIES[colour] : null;
              return (
                <div
                  key={idx}
                  className="border border-neutral-800 bg-neutral-950 p-1.5 flex items-center gap-2 min-h-[48px]"
                >
                  {city && colour && (
                    <>
                      <SpriteImage
                        src={getCitySpriteUrl(colour)}
                        alt={city.name}
                        fallback={colour}
                        className="w-10 h-10 shrink-0"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="font-medium truncate text-[13px]">{city.name}</div>
                        <div className="text-[13px] text-neutral-400">
                          {city.baseHealth}H · ${city.baseIncome}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border border-neutral-800 bg-neutral-950 p-2 text-[13px] space-y-0.5 shrink-0">
            <div className="text-neutral-400">Total Base</div>
            <div className="font-medium text-neutral-200">
              {showCities ? `${totalHp}H · $${totalIncome}/day` : '—'}
            </div>
          </div>
        </div>

        {/* Right: Towers List with Hover Tooltips */}
        <div className="flex flex-col gap-2 min-h-0">
          <div className="text-[15px] font-medium text-neutral-400">Towers</div>
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
            {Array.from({ length: towersLimit }).map((_, idx) => {
              const towerId = showTowers ? player.towers[idx] : undefined;
              const t = towerId ? TOWERS[towerId] : null;
              return (
                <div
                  key={idx}
                  onMouseMove={(e) => {
                    if (!t || !towerId) return;
                    onHover({
                      x: e.clientX,
                      y: e.clientY,
                      title: `${TOWER_EMOJIS[towerId]} ${t.name}`,
                      subtitle: `$${t.cost} · ${t.category}`,
                      body: t.description,
                    });
                  }}
                  onMouseLeave={() => onHover(null)}
                  className="border border-neutral-800 bg-neutral-950 p-1.5 flex items-center gap-2 min-h-[44px]"
                >
                  {t && towerId && (
                    <>
                      <span className="text-base shrink-0">{TOWER_EMOJIS[towerId]}</span>
                      <div className="min-w-0 leading-tight">
                        <div className="font-medium truncate text-[13px]">{t.name}</div>
                        <div className="text-[13px] text-neutral-400 capitalize">
                          ${t.cost} · {t.category}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}

export function DraftPage() {
  const { draft, notice, clearNotice, emitAck } = useGame();
  const [armedTowerId, setArmedTowerId] = useState<TowerId | null>(null);
  const [towerFilter, setTowerFilter] = useState<'all' | TowerCategory>('all');
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  useEffect(() => {
    setArmedTowerId(null);
    setTooltip(null);
  }, [draft?.stage, draft?.towerPickTurnUserId, draft?.you.towers.length]);

  if (!draft) return null;

  const { stage, config, deadlineAt, towerPickTurnUserId, you, opponent } = draft;
  const isMyTowerTurn = towerPickTurnUserId === you.userId;

  const stageTitle =
    stage === 'cities'
      ? 'City Picking Phase'
      : stage === 'towers'
        ? 'Tower Picking Phase'
        : 'Relic Picking Phase';

  const filteredTowers = ALL_TOWER_IDS.filter(
    (id) => towerFilter === 'all' || TOWERS[id].category === towerFilter
  );

  async function handleTowerClick(towerId: TowerId) {
    if (!isMyTowerTurn || you.towers.includes(towerId)) return;
    if (armedTowerId === towerId) {
      setArmedTowerId(null);
      await emitAck('draft:pick_tower', { towerId });
    } else {
      setArmedTowerId(towerId);
    }
  }

  return (
    <div className="min-h-screen lg:h-screen w-full bg-neutral-950 text-neutral-100 p-4 flex flex-col gap-3 lg:overflow-hidden">
      <CursorTooltip tooltip={tooltip} />

      {notice && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center justify-between gap-4 rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs shadow-lg">
          <span>{notice}</span>
          <button
            onClick={clearNotice}
            className="shrink-0 cursor-pointer text-neutral-400 hover:text-neutral-200"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top 3-Column Section: Left Loadout | Center Active Stage | Right Loadout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[3fr_4fr_3fr] gap-3">
        <LoadoutSidebar
          player={you}
          label="You"
          showCities={stage !== 'cities'}
          showTowers={stage === 'relics'}
          citiesLimit={config.citiesLimit}
          towersLimit={config.towersLimit}
          onHover={setTooltip}
        />

        {/* Center Active Picking Stage */}
        <main className="border border-neutral-800 bg-neutral-900/70 p-4 flex flex-col justify-between min-h-0 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2 text-sm">
            <span className="font-semibold">{stageTitle}</span>
            <span className="text-xs text-neutral-300">
              Time: <Countdown deadlineAt={deadlineAt} />
            </span>
          </div>

          {/* Stage-specific Center Workspace */}
          {stage === 'cities' && (
            <div className="grid grid-cols-2 gap-4 py-4 flex-1 items-center">
              {[
                { player: you, title: you.username, ready: you.citiesReady },
                { player: opponent, title: opponent.username, ready: opponent.citiesReady },
              ].map((side) => (
                <div key={side.player.userId} className="flex flex-col items-center gap-2">
                  <div className="text-xs text-neutral-400">
                    {side.title} {side.ready ? '[READY]' : ''}
                  </div>
                  <div className="flex flex-col gap-2">
                    {Array.from({ length: config.citiesLimit }).map((_, idx) => {
                      const colour = side.player.cities[idx];
                      return (
                        <div
                          key={idx}
                          className="w-18 h-18 border border-neutral-700 bg-neutral-950 flex items-center justify-center"
                          onMouseMove={(e) => {
                            if (!colour) return;
                            const c = CITIES[colour];
                            setTooltip({
                              x: e.clientX,
                              y: e.clientY,
                              title: `${c.name} City`,
                              subtitle: `${c.baseHealth}H · $${c.baseIncome}/day`,
                              body: `Starting Base Health: ${c.baseHealth}. Starting Income: $${c.baseIncome}/day.`,
                            });
                          }}
                          onMouseLeave={() => setTooltip(null)}
                        >
                          {colour ? (
                            <SpriteImage
                              src={getCitySpriteUrl(colour)}
                              alt={CITIES[colour].name}
                              fallback={colour}
                              className="w-16 h-16"
                            />
                          ) : (
                            <span className="text-[10px] text-neutral-600">?</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {stage === 'towers' && (
            <div className="flex flex-col justify-between flex-1 py-3 gap-3">
              <div className="text-center text-xs">
                {isMyTowerTurn ? (
                  <span className="text-neutral-100 font-semibold">Your turn to pick a tower</span>
                ) : (
                  <span className="text-neutral-400">Waiting for {opponent.username}...</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 flex-1 items-center py-2">
                {[you, opponent].map((side) => (
                  <div key={side.userId} className="flex flex-col items-center gap-2">
                    <div className="text-xs text-neutral-400">
                      {side.username} ({side.towers.length}/{config.towersLimit})
                    </div>
                    <div className="grid grid-flow-col grid-rows-5 gap-2">
                      {Array.from({ length: config.towersLimit }).map((_, idx) => {
                        const tid = side.towers[idx];
                        return (
                          <div
                            key={idx}
                            className="w-18 h-18 border border-neutral-700 bg-neutral-950 flex flex-col items-center justify-center text-base"
                            title={tid ? TOWERS[tid].name : undefined}
                            onMouseMove={(e) => {
                              if (!tid) return;
                              const t = TOWERS[tid];
                              setTooltip({
                                x: e.clientX,
                                y: e.clientY,
                                title: `${TOWER_EMOJIS[tid]} ${t.name}`,
                                subtitle: `$${t.cost} · ${t.category}`,
                                body: t.description,
                              });
                            }}
                            onMouseLeave={() => setTooltip(null)}
                          >
                            {tid ? (
                              <>
                                <span>{TOWER_EMOJIS[tid]}</span>
                                <span className="text-[10px] text-neutral-400 truncate max-w-[44px]">
                                  {TOWERS[tid].name}
                                </span>
                              </>
                            ) : (
                              <span className="text-[10px] text-neutral-600">?</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stage === 'relics' && (
            <div className="grid grid-cols-2 gap-4 py-4 flex-1 items-center">
              {[
                { player: you, title: you.username, ready: you.relicsReady },
                { player: opponent, title: opponent.username, ready: opponent.relicsReady },
              ].map((side) => (
                <div key={side.player.userId} className="flex flex-col items-center gap-2">
                  <div className="text-xs text-neutral-400">
                    {side.title} {side.ready ? '[READY]' : ''}
                  </div>
                  <div className="flex flex-wrap flex-col justify-center gap-2">
                    {Array.from({ length: config.relicsLimit }).map((_, idx) => {
                      const rid = side.player.relics[idx];
                      return (
                        <div
                          key={idx}
                          className="w-18 h-18 border border-neutral-700 bg-neutral-950 flex items-center justify-center"
                          onMouseMove={(e) => {
                            if (!rid) return;
                            const r = RELICS[rid];
                            setTooltip({
                              x: e.clientX,
                              y: e.clientY,
                              title: r.name,
                              subtitle: r.region,
                              body: r.description,
                            });
                          }}
                          onMouseLeave={() => setTooltip(null)}
                        >
                          {rid ? (
                            <SpriteImage
                              src={getRelicSpriteUrl(rid)}
                              alt={RELICS[rid].name}
                              fallback={rid.slice(0, 4)}
                              className="w-10 h-10"
                            />
                          ) : (
                            <span className="text-[10px] text-neutral-600">?</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        <LoadoutSidebar
          player={opponent}
          label="Opponent"
          showCities={stage !== 'cities'}
          showTowers={stage === 'relics'}
          citiesLimit={config.citiesLimit}
          towersLimit={config.towersLimit}
          onHover={setTooltip}
        />
      </div>

      {/* Bottom Tray: Controls Header + Scrollable / Spaced Pool */}
      <section className="shrink-0 lg:h-72 border border-neutral-800 bg-neutral-900 p-3 flex flex-col gap-3">
        {/* Bottom Tray Header (Filter / Search slot + Random / Ready buttons) */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {stage === 'cities' && (
              <span className="text-neutral-300">
                Select {config.citiesLimit} Cities ({you.cities.length}/{config.citiesLimit})
              </span>
            )}
            {stage === 'towers' && (
              <>
                {(['all', 'offence', 'defence', 'income', 'support'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setTowerFilter(cat)}
                    className={`px-2 py-1 border uppercase cursor-pointer ${towerFilter === cat
                      ? 'border-neutral-400 bg-neutral-800 text-neutral-100'
                      : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-neutral-200'
                      }`}
                  >
                    {cat}
                  </button>
                ))}
              </>
            )}
            {stage === 'relics' && (
              <span className="text-neutral-300">
                Select {config.relicsLimit} Relics ({you.relics.length}/{config.relicsLimit})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {stage === 'cities' && (
              <>
                <button
                  onClick={() => emitAck('draft:random_cities')}
                  className="px-3 py-1 border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
                >
                  Random Fill
                </button>
                <button
                  disabled={you.cities.length !== config.citiesLimit}
                  onClick={() => emitAck('draft:ready_cities')}
                  className="px-3 py-1 border border-neutral-500 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
                >
                  {you.citiesReady ? 'Unready' : 'Ready'}
                </button>
              </>
            )}
            {stage === 'towers' && isMyTowerTurn && (
              <button
                onClick={() => emitAck('draft:random_tower')}
                className="px-3 py-1 border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
              >
                Random Pick
              </button>
            )}
            {stage === 'relics' && (
              <button
                disabled={you.relics.length !== config.relicsLimit}
                onClick={() => emitAck('draft:ready_relics')}
                className="px-3 py-1 border border-neutral-500 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                {you.relicsReady ? 'Unready' : 'Ready'}
              </button>
            )}
          </div>
        </div>

        {/* Cities Pool (Evenly Spaced Row) */}
        {stage === 'cities' && (
          <div className="flex-1 min-h-0 flex flex-wrap justify-evenly items-center gap-3">
            {ALL_CITY_COLOURS.map((colour) => {
              const city = CITIES[colour];
              const selected = you.cities.includes(colour);

              return (
                <button
                  key={colour}
                  onClick={() => emitAck('draft:toggle_city', { colour })}
                  className={`flex items-center gap-3 p-2.5 border text-left cursor-pointer transition-colors ${selected
                    ? 'border-neutral-200 bg-neutral-800'
                    : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-800/60'
                    }`}
                >
                  <SpriteImage
                    src={getCitySpriteUrl(colour)}
                    alt={city.name}
                    fallback={colour}
                    className="w-20 h-20 shrink-0"
                  />
                  <div className="text-xs space-y-0.5 min-w-[80px]">
                    <div className="font-semibold text-sm">{city.name}</div>
                    <div className="text-neutral-300">{city.baseHealth}H</div>
                    <div className="text-neutral-400">${city.baseIncome}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Towers Pool (Horizontal Scroll + 2-Click Confirm + Cursor Tooltip) */}
        {stage === 'towers' && (
          <div className="flex-1 min-h-0 grid grid-flow-col grid-rows-2 auto-cols-[152px] gap-2 overflow-x-auto pb-1 scrollbar-none">
            {filteredTowers.map((towerId) => {
              const t = TOWERS[towerId];
              const picked = you.towers.includes(towerId);
              const armed = armedTowerId === towerId;

              return (
                <button
                  key={towerId}
                  disabled={!isMyTowerTurn || picked}
                  onClick={() => void handleTowerClick(towerId)}
                  onMouseMove={(e) =>
                    setTooltip({
                      x: e.clientX,
                      y: e.clientY,
                      title: `${TOWER_EMOJIS[towerId]} ${t.name}`,
                      subtitle: `$${t.cost} · ${t.category}`,
                      body: t.description,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                  className={`p-2.5 border text-left text-xs space-y-1 transition-colors cursor-pointer disabled:cursor-default ${picked
                    ? 'border-neutral-800 bg-neutral-950 opacity-35'
                    : armed
                      ? 'border-amber-400 bg-amber-950/35'
                      : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-800/70 disabled:opacity-50'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg">{TOWER_EMOJIS[towerId]}</span>
                    <span className="text-neutral-300 font-medium">${t.cost}</span>
                  </div>
                  <div className="font-semibold text-sm truncate">{t.name}</div>
                  <div className="text-[10px] uppercase text-neutral-400">{t.category}</div>
                  {armed && (
                    <div className="text-[10px] text-amber-300 font-medium pt-0.5">
                      Click again to pick
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Relics Pool (Horizontal Scroll + Name Above Icon + Cursor Tooltip) */}
        {stage === 'relics' && (
          <div className="flex-1 min-h-0 grid grid-flow-col grid-rows-2 auto-cols-[120px] gap-2 overflow-x-auto pb-1 scrollbar-none">
            {ALL_RELIC_IDS.map((relicId) => {
              const r = RELICS[relicId];
              const selected = you.relics.includes(relicId);
              const shortName = r.name.replace('Relic of ', '');

              return (
                <button
                  key={relicId}
                  onClick={() => emitAck('draft:toggle_relic', { relicId })}
                  onMouseMove={(e) =>
                    setTooltip({
                      x: e.clientX,
                      y: e.clientY,
                      title: r.name,
                      subtitle: r.region,
                      body: r.description,
                    })
                  }
                  onMouseLeave={() => setTooltip(null)}
                  className={`p-2.5 border flex flex-col items-center gap-2 text-xs cursor-pointer transition-colors ${selected
                    ? 'border-neutral-200 bg-neutral-800'
                    : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-800/70'
                    }`}
                >
                  <span className="font-medium text-center truncate w-full">{shortName}</span>
                  <SpriteImage
                    src={getRelicSpriteUrl(relicId)}
                    alt={r.name}
                    fallback={shortName}
                    className="w-12 h-12"
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}