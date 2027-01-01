import { TOWERS, TowerId } from '@conquest/shared';
import { TOWER_EMOJIS } from '../../assets/gameAssets';
import { TooltipData } from '../CursorTooltip';

interface Props {
  kitTowers: TowerId[];
  kitCosts: Partial<Record<TowerId, number>>;
  money: number;
  isMyTurn: boolean;
  kitDamage: Partial<Record<TowerId, number>>;
  onBuy: (towerId: TowerId) => void;
  onTooltip: (tooltip: TooltipData | null) => void;
}

export function ShopBar({ kitTowers, kitCosts, money, isMyTurn, kitDamage, onBuy, onTooltip }: Props) {
  return (
    <section className="border border-neutral-800 bg-neutral-900 p-2.5 space-y-2">
      <div className="text-sm font-medium text-neutral-400">Shop</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-1.5">
       {kitTowers.map((towerId) => {
          const def = TOWERS[towerId];
          const cost = kitCosts[towerId] ?? def.cost;
          const canAfford = money >= cost;
          const unavailable = !isMyTurn || !canAfford;
          const dmg = kitDamage?.[towerId];

          return (
            <button
              key={towerId}
              type="button"
              aria-disabled={unavailable}
              onClick={() => {
                if (!unavailable) onBuy(towerId);
              }}
              onMouseMove={(e) =>
                onTooltip({
                  x: e.clientX,
                  y: e.clientY,
                  title: `${TOWER_EMOJIS[towerId]} ${def.name}`,
                  subtitle: `$${cost} · ${def.category}`,
                  body:
                    dmg !== undefined
                      ? `${def.description} (Current damage: ${dmg})`
                      : def.description,
                })
              }
              onMouseLeave={() => onTooltip(null)}
              className={`border border-neutral-700 bg-neutral-950 px-2.5 py-1.5 text-left text-sm flex items-center justify-between gap-2 ${
                unavailable
                  ? 'opacity-40 cursor-not-allowed'
                  : 'hover:bg-neutral-800 cursor-pointer'
              }`}
            >
              <span className="truncate font-medium">
                {TOWER_EMOJIS[towerId]} {def.name}
              </span>
              <span className="text-neutral-300 shrink-0">${cost}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}