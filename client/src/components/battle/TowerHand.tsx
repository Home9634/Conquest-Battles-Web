import {
  ClientTowerView,
  InventoryTowerPreviewDelta,
  TOWERS,
  TowerId,
  UseTarget,
} from '@conquest/shared';
import { TOWER_EMOJIS } from '../../assets/gameAssets';
import { TooltipData } from '../CursorTooltip';

interface Props {
  inventory: ClientTowerView[];
  stash: Partial<Record<TowerId, number>>;
  allowSellTowers: boolean;
  isMyTurn: boolean;
  selectedTowerId: string | null;
  targetingMode: 'none' | 'city' | 'inventory_offence';
  hoveredInventoryDelta?: InventoryTowerPreviewDelta;
  onPickTower: (towerId: string) => void;
  onTargetInventoryTower: (targetTowerId: string) => void;
  onHoverInventoryTarget: (target: UseTarget | null) => void;
  onSellTower: (towerId: string) => void;
  onDragEnd: () => void;
  onTooltip: (tooltip: TooltipData | null) => void;
}

export function TowerHand({
  inventory,
  stash,
  allowSellTowers,
  isMyTurn,
  selectedTowerId,
  targetingMode,
  hoveredInventoryDelta,
  onPickTower,
  onTargetInventoryTower,
  onHoverInventoryTarget,
  onSellTower,
  onDragEnd,
  onTooltip,
}: Props) {
  const stashEntries = (Object.entries(stash) as [TowerId, number][]).filter(([, n]) => n > 0);

  return (
    <section className="border border-neutral-800 bg-neutral-900 p-2.5 flex flex-col gap-2 flex-1 min-h-0">
      <div className="flex items-center justify-between text-sm font-medium text-neutral-400 shrink-0">
        <span>Inventory ({inventory.length}) — click or drag</span>
        {stashEntries.length > 0 && (
          <div className="flex gap-1.5">
            {stashEntries.map(([id, count]) => (
              <span key={id} className="border border-neutral-700 bg-neutral-950 px-1.5 py-0.5 text-neutral-200">
                {TOWER_EMOJIS[id]} ×{count}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {inventory.length === 0 ? (
          <div className="text-sm text-neutral-500">Empty. Buy towers from your shop above.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-1.5">
            {inventory.map((t) => {
              const def = TOWERS[t.towerId];
              const isSelected = selectedTowerId === t.id;
              const isBoostTarget =
                targetingMode === 'inventory_offence' &&
                !isSelected &&
                def.category === 'offence';

              const previewMatch =
                hoveredInventoryDelta?.towerInstanceId === t.id ? hoveredInventoryDelta : undefined;

              return (
                <div
                  key={t.id}
                  draggable={isMyTurn}
                  onDragStart={() => {
                    onTooltip(null);
                    onPickTower(t.id);
                  }}
                  onDragEnd={onDragEnd}
                  onDragOver={(e) => {
                    if (isBoostTarget) {
                      e.preventDefault();
                      onHoverInventoryTarget({ kind: 'inventory_tower', towerInstanceId: t.id });
                    }
                  }}
                  onDrop={(e) => {
                    if (isBoostTarget) {
                      e.preventDefault();
                      onTargetInventoryTower(t.id);
                    }
                  }}
                  onMouseMove={(e) => {
                    if (isBoostTarget) {
                      onHoverInventoryTarget({ kind: 'inventory_tower', towerInstanceId: t.id });
                    }
                    onTooltip({
                      x: e.clientX,
                      y: e.clientY,
                      title: `${TOWER_EMOJIS[t.towerId]} ${def.name}`,
                      subtitle: def.category,
                      body: def.description,
                    });
                  }}
                  onMouseLeave={() => {
                    onTooltip(null);
                    if (isBoostTarget) onHoverInventoryTarget(null);
                  }}
                  onClick={() => {
                    if (!isMyTurn) return;
                    if (isBoostTarget) {
                      onTargetInventoryTower(t.id);
                    } else {
                      onPickTower(t.id);
                    }
                  }}
                  className={`border p-2 text-sm space-y-1 select-none ${
                    isSelected
                      ? 'border-neutral-200 bg-neutral-800'
                      : isBoostTarget
                      ? 'border-neutral-400 bg-neutral-800/80 cursor-pointer'
                      : isMyTurn
                      ? 'border-neutral-700 bg-neutral-950 hover:bg-neutral-800/60 cursor-pointer'
                      : 'border-neutral-800 bg-neutral-950 opacity-75'
                  }`}
                >
                  <div className="flex justify-between font-medium">
                    <span>
                      {TOWER_EMOJIS[t.towerId]} {def.name}
                    </span>
                    <span className="text-sm text-neutral-400 uppercase">{def.category[0]}</span>
                  </div>

                  <div className="text-sm text-neutral-300 flex flex-wrap gap-x-2">
                    {t.computedDamage !== undefined && <span>Dmg: {t.computedDamage}</span>}
                    {t.computedBonusDamage !== undefined && <span>+{t.computedBonusDamage} Bonus</span>}
                    {t.computedDefence !== undefined && <span>Def: {t.computedDefence}</span>}
                    {t.computedIncome !== undefined && <span>+${t.computedIncome}/d</span>}
                    {t.computedHealing !== undefined && <span>+{t.computedHealing}H</span>}
                  </div>

                  {t.modifiers.length > 0 && (
                    <div className="text-sm text-neutral-400 truncate">
                      {t.modifiers.map((m) => `+${m.value}% ${m.source}`).join(', ')}
                    </div>
                  )}

                  {previewMatch && (
                    <div className="border border-neutral-500 bg-neutral-900 p-1 text-[11px] text-neutral-100">
                      Dmg: {previewMatch.damageBefore} → {previewMatch.damageAfter}
                    </div>
                  )}

                  {allowSellTowers && (
                    <div className="pt-0.5 flex justify-end">
                      <button
                        type="button"
                        disabled={!isMyTurn}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSellTower(t.id);
                        }}
                        className="px-2 py-0.5 border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
                      >
                        Sell (${t.worth})
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}