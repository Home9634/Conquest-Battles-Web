import { useEffect, useState } from 'react';
import {
  PreviewAckResponse,
  RELICS,
  TargetPreview,
  TOWERS,
  UseTarget,
} from '@conquest/shared';
import { getRelicSpriteUrl, TOWER_EMOJIS } from '../assets/gameAssets';
import { Countdown } from '../components/Countdown';
import { CursorTooltip, TooltipData } from '../components/CursorTooltip';
import { SpriteImage } from '../components/SpriteImage';
import { CityCard } from '../components/battle/CityCard';
import { PlayerSummaryBar } from '../components/battle/PlayerSummaryBar';
import { RelicStrip } from '../components/battle/RelicStrip';
import { ShopBar } from '../components/battle/ShopBar';
import { TowerHand } from '../components/battle/TowerHand';
import { useGame } from '../context/GameContext';

function targetsEqual(a: UseTarget, b: UseTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'inventory_tower' && b.kind === 'inventory_tower') {
    return a.towerInstanceId === b.towerInstanceId;
  }
  if (a.kind !== 'inventory_tower' && b.kind !== 'inventory_tower' && a.kind !== 'self' && b.kind !== 'self') {
    return a.cityId === b.cityId;
  }
  if (a.kind === 'self' && b.kind === 'self') return true;
  return false;
}

export function BattlePage() {
  const { battle, notice, clearNotice, emitAck } = useGame();
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<TargetPreview[]>([]);
  const [hoveredTarget, setHoveredTarget] = useState<UseTarget | null>(null);
  const [expandAll, setExpandAll] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  useEffect(() => {
    setSelectedTowerId(null);
    setPreviews([]);
    setHoveredTarget(null);
  }, [battle?.view]);

  if (!battle) return null;

  const { view, turnDeadlineAt } = battle;
  const isMyTurn = view.turnPlayerId === view.you.userId && !view.winnerId;

  const selectedTower = view.you.inventory.find((t) => t.id === selectedTowerId);
  const selectedDef = selectedTower ? TOWERS[selectedTower.towerId] : null;
  const targetingMode: 'none' | 'city' | 'inventory_offence' = !selectedDef
    ? 'none'
    : selectedDef.targetType === 'inventory_offence'
      ? 'inventory_offence'
      : 'city';

  const activePreview = hoveredTarget
    ? previews.find((p) => targetsEqual(p.target, hoveredTarget))
    : undefined;

  async function selectOrDragTower(towerInstanceId: string) {
    if (!isMyTurn) return;
    if (selectedTowerId === towerInstanceId) {
      setSelectedTowerId(null);
      setPreviews([]);
      setHoveredTarget(null);
      return;
    }

    setSelectedTowerId(towerInstanceId);
    setHoveredTarget(null);
    const res = await emitAck<{ towerInstanceId: string }, PreviewAckResponse>('battle:preview', {
      towerInstanceId,
    });
    if (res.ok && res.previews) {
      setPreviews(res.previews);
    }
  }

  async function executeUse(target: UseTarget) {
    if (!selectedTowerId) return;
    await emitAck('battle:action', {
      type: 'USE_TOWER',
      towerInstanceId: selectedTowerId,
      target,
    });
  }

  return (
    <div className="min-h-screen lg:h-screen w-full bg-neutral-950 text-neutral-100 p-3 flex flex-col gap-2 lg:overflow-hidden">
      <CursorTooltip tooltip={tooltip} />

      {/* Top Controls Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm">Day {view.day}</span>
          {view.day === 1 && (
            <span className="text-neutral-400">(No attacks on Day 1)</span>
          )}
          <span className="text-neutral-300">
            Turn: <strong>{isMyTurn ? 'You' : view.opponent.username}</strong>{' '}
            {!view.winnerId && <Countdown deadlineAt={turnDeadlineAt} />}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setExpandAll((v) => !v)}
            className={`px-2.5 py-1 border cursor-pointer ${expandAll
              ? 'border-neutral-300 bg-neutral-800 text-neutral-100'
              : 'border-neutral-700 bg-neutral-950 hover:bg-neutral-800'
              }`}
          >
            {expandAll ? 'Collapse All' : 'Expand All'}
          </button>
          <button
            onClick={() => setShowLog((v) => !v)}
            className="px-2.5 py-1 border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
          >
            {showLog ? 'Hide Log' : 'Battle Log'}
          </button>
          {!view.winnerId ? (
            <>
              <button
                disabled={!isMyTurn}
                onClick={() => emitAck('battle:action', { type: 'END_TURN' })}
                className="px-3 py-1 border border-neutral-500 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                End Day
              </button>
              <button
                onClick={() => emitAck('battle:action', { type: 'RESIGN' })}
                className="px-3 py-1 border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 cursor-pointer"
              >
                Resign
              </button>
            </>
          ) : (
            <button
              onClick={() => emitAck('room:leave')}
              className="px-3 py-1 border border-neutral-400 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
            >
              Return to Lobby
            </button>
          )}
        </div>
      </header>

      {notice && (
        <div className="shrink-0 flex items-center justify-between border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs">
          <span>{notice}</span>
          <button onClick={clearNotice} className="text-neutral-400 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Option A Grid: Left Board (70%) | Right Command Column (30%) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[7fr_3fr] gap-3">
        {/* LEFT: Game Board */}
        <main className="border border-neutral-800 bg-neutral-900/40 p-3 flex flex-col justify-between gap-3 min-h-0 relative">
          {/* Opponent Stats + Cities */}
          <PlayerSummaryBar
            label="Opponent"
            player={view.opponent}
            isTurn={view.turnPlayerId === view.opponent.userId && !view.winnerId}
          />
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {view.opponent.cities.map((city) => {
                const target: UseTarget = { kind: 'enemy_city', cityId: city.id };
                const isValid =
                  isMyTurn && selectedDef?.targetType === 'enemy_city' && city.health > 0;
                const isHovered = !!hoveredTarget && targetsEqual(hoveredTarget, target);
                const cityDelta = activePreview?.cityDeltas.find(
                  (d) => d.owner === 'opponent' && d.cityId === city.id
                );

                return (
                  <CityCard
                    key={city.id}
                    city={city}
                    isValidTarget={isValid}
                    isHovered={isHovered}
                    expandAll={expandAll}
                    dropdownDirection="up"
                    preview={cityDelta}
                    onSelect={() => executeUse(target)}
                    onHoverStart={() => setHoveredTarget(target)}
                    onHoverEnd={() => setHoveredTarget(null)}
                    onTooltip={setTooltip}
                  />
                );
              })}
            </div>

            {/* Center Arena Strip: Winner / Active Preview / Latest Log */}
            <div className="h-10 flex flex-col items-center justify-center text-center text-xs">
              {view.winnerId && (
                <div className="border border-neutral-400 bg-neutral-900 px-4 py-2 text-sm font-semibold">
                  {view.winnerId === view.you.userId ? 'Victory!' : 'Defeat.'} (
                  {view.winReason === 'resign' ? 'Resignation' : 'All main cities destroyed'})
                </div>
              )}

              {selectedDef?.targetType === 'self' && (
                <button
                  type="button"
                  onClick={() => executeUse({ kind: 'self' })}
                  onMouseEnter={() => setHoveredTarget({ kind: 'self' })}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onDragLeave={() => setHoveredTarget(null)}
                  onDragOver={(e) => {
                    e.preventDefault(); // required for onDrop to fire
                    setHoveredTarget({ kind: 'self' });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    executeUse({ kind: 'self' });
                  }}
                  className={`border px-4 py-2 text-sm font-semibold cursor-pointer ${hoveredTarget?.kind === 'self'
                    ? 'border-neutral-200 bg-neutral-800'
                    : 'border-neutral-400 bg-neutral-900 hover:bg-neutral-800'
                    }`}
                >
                  Use on Self
                </button>
              )}
              {selectedDef ? (
                <div className="border border-neutral-700 bg-neutral-900 px-3 py-1.5 flex flex-wrap items-center justify-center gap-2">
                  <span>
                    Selected: <strong>{selectedDef.name}</strong>
                  </span>
                  {activePreview ? (
                    activePreview.ok ? (
                      <span className="text-neutral-200">
                        {activePreview.peAfter !== activePreview.peBefore &&
                          `PE ${activePreview.peBefore}→${activePreview.peAfter} `}
                        {activePreview.idrAfter !== activePreview.idrBefore &&
                          `IDR ${activePreview.idrBefore}%→${activePreview.idrAfter}% `}
                        {activePreview.maxHealingAfter !== activePreview.maxHealingBefore &&
                          `Heal ${activePreview.maxHealingBefore}→${activePreview.maxHealingAfter} `}
                        {activePreview.rngNotes.length > 0 &&
                          `[${activePreview.rngNotes.join(' · ')}]`}
                      </span>
                    ) : (
                      <span className="text-red-400">{activePreview.error}</span>
                    )
                  ) : (
                    <span className="text-neutral-400">Hover or drop on a highlighted target</span>
                  )}
                  <button
                    onClick={() => {
                      setSelectedTowerId(null);
                      setPreviews([]);
                      setHoveredTarget(null);
                    }}
                    className="text-neutral-400 hover:text-neutral-200 underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                view.log.length > 0 && (
                  <div className="text-neutral-500 truncate max-w-full">
                    {view.log[view.log.length - 1]}
                  </div>
                )
              )}
            </div>

            {/* Your Cities + Stats */}
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {view.you.cities.map((city) => {
                  const target: UseTarget = { kind: 'friendly_city', cityId: city.id };
                  const isValid =
                    isMyTurn && selectedDef?.targetType === 'friendly_city' && city.health > 0;
                  const isHovered = !!hoveredTarget && targetsEqual(hoveredTarget, target);
                  const cityDelta = activePreview?.cityDeltas.find(
                    (d) => d.owner === 'you' && d.cityId === city.id
                  );

                  return (
                    <CityCard
                      key={city.id}
                      city={city}
                      isValidTarget={isValid}
                      isHovered={isHovered}
                      expandAll={expandAll}
                      dropdownDirection="down"
                      preview={cityDelta}
                      onSelect={() => executeUse(target)}
                      onHoverStart={() => setHoveredTarget(target)}
                      onHoverEnd={() => setHoveredTarget(null)}
                      onTooltip={setTooltip}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <PlayerSummaryBar label="You" player={view.you} isTurn={isMyTurn} />

          {/* Optional Floating Battle Log Drawer */}
          {showLog && (
            <div className="absolute right-3 top-14 z-40 w-80 max-h-72 border border-neutral-600 bg-neutral-950/95 p-3 text-xs space-y-1.5 shadow-xl overflow-y-auto">
              <div className="flex justify-between font-medium border-b border-neutral-800 pb-1">
                <span>Battle Log</span>
                <button onClick={() => setShowLog(false)} className="text-neutral-400 cursor-pointer">
                  Close
                </button>
              </div>
              {view.log.map((entry, idx) => (
                <div key={idx} className="text-neutral-300">
                  {entry}
                </div>
              ))}
            </div>
          )}
        </main>

        {/* RIGHT: Opponent Info -> Shop -> Inventory -> Your Relics */}
        <aside className="flex flex-col gap-2 min-h-0">
          {/* Top Right: Opponent Kit Towers & Relics */}
          <section className="shrink-0 border border-neutral-800 bg-neutral-900 p-2.5 space-y-1.5 text-xs">
            <div className="text-[11px] font-medium text-neutral-400">
              {view.opponent.username}&apos;s Towers &amp; Relics
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5">

              <div className="flex flex-wrap items-center gap-1.5">
                {view.opponent.kitTowers.map((tid) => {
                  const def = TOWERS[tid];
                  return (
                    <span
                      key={tid}
                      onMouseMove={(e) =>
                        setTooltip({
                          x: e.clientX,
                          y: e.clientY,
                          title: `${TOWER_EMOJIS[tid]} ${def.name}`,
                          subtitle: `$${def.cost} · ${def.category}`,
                          body: def.description,
                        })
                      }
                      onMouseLeave={() => setTooltip(null)}
                      className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-lg"
                    >
                      {TOWER_EMOJIS[tid]}
                    </span>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 h-full">
                {view.opponent.relics.map((rid) => {
                  const r = RELICS[rid];
                  if (!r) return null;
                  return (
                    <div
                      key={rid}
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
                      className="border border-neutral-800 bg-neutral-950 p-0.5"
                    >
                      <SpriteImage
                        src={getRelicSpriteUrl(rid)}
                        alt={r.name}
                        fallback={r.name.replace('Relic of ', '').slice(0, 3)}
                        className="h-8 w-8"
                      />
                    </div>
                  );
                })}
              </div>


            </div>
          </section>

          <ShopBar
            kitTowers={view.you.kitTowers}
            kitCosts={view.you.kitCosts}
            money={view.you.money}
            isMyTurn={isMyTurn}
            kitDamage={view.you.kitDamage}
            onBuy={(towerId) => void emitAck('battle:action', { type: 'BUY_TOWER', towerId })}
            onTooltip={setTooltip}
          />

          <TowerHand
            inventory={view.you.inventory}
            stash={view.you.stash}
            allowSellTowers={view.config.allowSellTowers}
            isMyTurn={isMyTurn}
            selectedTowerId={selectedTowerId}
            targetingMode={targetingMode}
            hoveredInventoryDelta={activePreview?.inventoryDelta}
            onPickTower={(id) => void selectOrDragTower(id)}
            onTargetInventoryTower={(targetId) =>
              void executeUse({ kind: 'inventory_tower', towerInstanceId: targetId })
            }
            onHoverInventoryTarget={setHoveredTarget}
            onSellTower={(id) =>
              void emitAck('battle:action', { type: 'SELL_TOWER', towerInstanceId: id })
            }
            onDragEnd={() => setHoveredTarget(null)}
            onTooltip={setTooltip}
          />

          <RelicStrip
            title="Your Relics"
            player={view.you}
            opponentCities={view.opponent.cities}
            day={view.day}
            onTooltip={setTooltip}
          />
        </aside>
      </div>
    </div>
  );
}