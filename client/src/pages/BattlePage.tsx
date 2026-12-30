import { useEffect, useState } from 'react';
import {
  PreviewAckResponse,
  TargetPreview,
  TOWERS,
  UseTarget,
} from '@conquest/shared';
import { Countdown } from '../components/Countdown';
import { CityCard } from '../components/battle/CityCard';
import { PlayerSummaryBar } from '../components/battle/PlayerSummaryBar';
import { ShopBar } from '../components/battle/ShopBar';
import { TowerHand } from '../components/battle/TowerHand';
import { useGame } from '../context/GameContext';

function targetsEqual(a: UseTarget, b: UseTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'inventory_tower' && b.kind === 'inventory_tower') {
    return a.towerInstanceId === b.towerInstanceId;
  }
  if (a.kind !== 'inventory_tower' && b.kind !== 'inventory_tower') {
    return a.cityId === b.cityId;
  }
  return false;
}

export function BattlePage() {
  const { battle, notice, clearNotice, emitAck } = useGame();
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<TargetPreview[]>([]);
  const [hoveredTarget, setHoveredTarget] = useState<UseTarget | null>(null);

  // Clear selection/previews whenever game state advances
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
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-4 max-w-6xl mx-auto space-y-3">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3 text-sm">
        <div className="flex items-center gap-3">
          <span className="font-semibold">Day {view.day}</span>
          {view.day === 1 && (
            <span className="text-xs text-neutral-400">(No attacks on Day 1)</span>
          )}
          <span className="text-xs text-neutral-300">
            Turn: <strong>{isMyTurn ? 'You' : view.opponent.username}</strong>{' '}
            {!view.winnerId && <Countdown deadlineAt={turnDeadlineAt} />}
          </span>
        </div>

        <div className="flex gap-2 text-xs">
          {!view.winnerId ? (
            <>
              <button
                disabled={!isMyTurn}
                onClick={() => emitAck('battle:action', { type: 'END_TURN' })}
                className="px-3 py-1.5 border border-neutral-600 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
              >
                End Day
              </button>
              <button
                onClick={() => emitAck('battle:action', { type: 'RESIGN' })}
                className="px-3 py-1.5 border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 cursor-pointer"
              >
                Resign
              </button>
            </>
          ) : (
            <button
              onClick={() => emitAck('room:leave')}
              className="px-3 py-1.5 border border-neutral-500 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
            >
              Return to Lobby
            </button>
          )}
        </div>
      </header>

      {/* Winner Banner */}
      {view.winnerId && (
        <div className="border border-neutral-400 bg-neutral-900 p-3 text-sm font-medium">
          {view.winnerId === view.you.userId ? 'Victory!' : 'Defeat.'} (
          {view.winReason === 'resign' ? 'Resignation' : 'All main cities destroyed'})
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs">
          <span>{notice}</span>
          <button onClick={clearNotice} className="text-neutral-400 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Opponent Side */}
      <PlayerSummaryBar
        label="Opponent"
        player={view.opponent}
        isTurn={view.turnPlayerId === view.opponent.userId && !view.winnerId}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
              owner="opponent"
              isValidTarget={isValid}
              isHovered={isHovered}
              preview={cityDelta}
              onSelect={() => executeUse(target)}
              onHoverStart={() => setHoveredTarget(target)}
              onHoverEnd={() => setHoveredTarget(null)}
            />
          );
        })}
      </div>

      {/* Preview Status Strip */}
      {selectedDef && (
        <div className="border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs flex flex-wrap justify-between gap-2">
          <div>
            Selected: <strong>{selectedDef.name}</strong> —{' '}
            {activePreview ? (
              activePreview.ok ? (
                <span className="text-neutral-200">
                  Ready to use
                  {activePreview.peAfter !== activePreview.peBefore &&
                    ` | PE: ${activePreview.peBefore} -> ${activePreview.peAfter}`}
                  {activePreview.idrAfter !== activePreview.idrBefore &&
                    ` | IDR: ${activePreview.idrBefore}% -> ${activePreview.idrAfter}%`}
                  {activePreview.maxHealingAfter !== activePreview.maxHealingBefore &&
                    ` | Daily Heal: ${activePreview.maxHealingBefore} -> ${activePreview.maxHealingAfter}`}
                  {activePreview.rngNotes.length > 0 &&
                    ` | RNG: ${activePreview.rngNotes.join(', ')}`}
                </span>
              ) : (
                <span className="text-red-400">{activePreview.error}</span>
              )
            ) : (
              <span className="text-neutral-400">Hover or drop on a highlighted target to preview.</span>
            )}
          </div>
          <button
            onClick={() => {
              setSelectedTowerId(null);
              setPreviews([]);
              setHoveredTarget(null);
            }}
            className="text-neutral-400 hover:text-neutral-200 cursor-pointer"
          >
            Cancel selection
          </button>
        </div>
      )}

      {/* Your Side */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
              owner="you"
              isValidTarget={isValid}
              isHovered={isHovered}
              preview={cityDelta}
              onSelect={() => executeUse(target)}
              onHoverStart={() => setHoveredTarget(target)}
              onHoverEnd={() => setHoveredTarget(null)}
            />
          );
        })}
      </div>

      <PlayerSummaryBar
        label="You"
        player={view.you}
        isTurn={isMyTurn}
      />

      {/* Hand + Shop */}
      <TowerHand
        inventory={view.you.inventory}
        isMyTurn={isMyTurn}
        selectedTowerId={selectedTowerId}
        targetingMode={targetingMode}
        hoveredInventoryDelta={activePreview?.inventoryDelta}
        allowSellTowers={view.config.allowSellTowers}
        onPickTower={(id) => void selectOrDragTower(id)}
        onTargetInventoryTower={(targetId) =>
          void executeUse({ kind: 'inventory_tower', towerInstanceId: targetId })
        }
        onHoverInventoryTarget={setHoveredTarget}
        onSellTower={(id) => void emitAck('battle:action', { type: 'SELL_TOWER', towerInstanceId: id })}
        onDragEnd={() => setHoveredTarget(null)}
      />

      <ShopBar
        kitTowers={view.you.kitTowers}
        kitCosts={view.you.kitCosts}
        money={view.you.money}
        isMyTurn={isMyTurn}
        onBuy={(towerId) => void emitAck('battle:action', { type: 'BUY_TOWER', towerId })}
      />

      {/* Battle Log */}
      <section className="border border-neutral-800 bg-neutral-900 p-3 text-xs space-y-1">
        <div className="font-medium text-neutral-300">Battle Log</div>
        <div className="max-h-32 overflow-y-auto space-y-0.5 text-neutral-400">
          {view.log.map((entry, idx) => (
            <div key={idx}>{entry}</div>
          ))}
        </div>
      </section>
    </div>
  );
}