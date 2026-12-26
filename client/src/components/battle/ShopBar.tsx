import { TOWERS, TowerId } from '@conquest/shared';

interface Props {
  kitTowers: TowerId[];
  kitCosts: Partial<Record<TowerId, number>>;
  money: number;
  isMyTurn: boolean;
  onBuy: (towerId: TowerId) => void;
}

export function ShopBar({ kitTowers, kitCosts, money, isMyTurn, onBuy }: Props) {
  return (
    <section className="border border-neutral-800 bg-neutral-900 p-3 space-y-2">
      <div className="text-xs font-medium text-neutral-300">Shop (Your Kit)</div>
      <div className="flex flex-wrap gap-2">
        {kitTowers.map((towerId) => {
          const def = TOWERS[towerId];
          const cost = kitCosts[towerId] ?? def.cost;
          const canAfford = money >= cost;

          return (
            <button
              key={towerId}
              disabled={!isMyTurn || !canAfford}
              onClick={() => onBuy(towerId)}
              title={def.description}
              className="border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-40 px-3 py-2 text-left text-xs cursor-pointer"
            >
              <div className="font-medium">
                {def.name} — ${cost}
              </div>
              <div className="text-neutral-400 uppercase">{def.category}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}