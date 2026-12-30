import {
  ClientTowerView,
  InventoryTowerPreviewDelta,
  TOWERS,
  UseTarget,
} from '@conquest/shared';

interface Props {
  inventory: ClientTowerView[];
  isMyTurn: boolean;
  selectedTowerId: string | null;
  targetingMode: 'none' | 'city' | 'inventory_offence';
  hoveredInventoryDelta?: InventoryTowerPreviewDelta;
  allowSellTowers: boolean;
  onPickTower: (towerId: string) => void;
  onTargetInventoryTower: (targetTowerId: string) => void;
  onHoverInventoryTarget: (target: UseTarget | null) => void;
  onSellTower: (towerId: string) => void;
  onDragEnd: () => void;
}

export function TowerHand({
  inventory,
  isMyTurn,
  selectedTowerId,
  targetingMode,
  hoveredInventoryDelta,
  allowSellTowers,
  onPickTower,
  onTargetInventoryTower,
  onHoverInventoryTarget,
  onSellTower,
  onDragEnd,
}: Props) {
  return (
    <section className="border border-neutral-800 bg-neutral-900 p-3 space-y-2">
      <div className="text-xs font-medium text-neutral-300">
        Your Hand ({inventory.length}) — click or drag a tower onto a target
      </div>

      {inventory.length === 0 ? (
        <div className="text-xs text-neutral-500">Empty. Buy towers from your kit below.</div>
      ) : (
        <div className="flex flex-wrap gap-2">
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
                onDragStart={() => onPickTower(t.id)}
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
                onMouseEnter={() => {
                  if (isBoostTarget) {
                    onHoverInventoryTarget({ kind: 'inventory_tower', towerInstanceId: t.id });
                  }
                }}
                onMouseLeave={() => {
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
                className={`border p-2 w-44 text-xs space-y-1 select-none ${isSelected
                    ? 'border-neutral-200 bg-neutral-800'
                    : isBoostTarget
                      ? 'border-neutral-400 bg-neutral-800/80 cursor-pointer'
                      : isMyTurn
                        ? 'border-neutral-700 bg-neutral-950 hover:bg-neutral-800/60 cursor-pointer'
                        : 'border-neutral-800 bg-neutral-950 opacity-75'
                  }`}
              >
                <div className="flex justify-between font-medium">
                  <span>{def.name}</span>
                  <span className="text-neutral-400 uppercase">{def.category[0]}</span>
                </div>

                <div className="text-neutral-300">
                  {t.computedDamage !== undefined && <div>Dmg: {t.computedDamage}</div>}
                  {t.computedBonusDamage !== undefined && <div>Bonus: +{t.computedBonusDamage}</div>}
                  {t.computedDefence !== undefined && <div>Def: {t.computedDefence}</div>}
                  {t.computedIncome !== undefined && <div>Inc: +${t.computedIncome}</div>}
                  {t.computedHealing !== undefined && <div>Heal: +{t.computedHealing}</div>}
                </div>

                {t.modifiers.length > 0 && (
                  <div className="text-neutral-400">
                    Mods: {t.modifiers.map((m) => `+${m.value}% ${m.source}`).join(', ')}
                  </div>
                )}

                {previewMatch && (
                  <div className="border border-neutral-500 bg-neutral-900 p-1 text-neutral-100">
                    Dmg: {previewMatch.damageBefore} -&gt; {previewMatch.damageAfter}
                  </div>
                )}

                {allowSellTowers && (
                  <div className="pt-1 flex justify-end">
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
    </section>
  );
}