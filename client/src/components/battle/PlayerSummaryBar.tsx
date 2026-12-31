import { OpponentPublicView, PlayerPublicView } from '@conquest/shared';

interface Props {
  label: string;
  player: PlayerPublicView | OpponentPublicView;
  isTurn: boolean;
}

export function PlayerSummaryBar({ label, player, isTurn }: Props) {
  const totalIncome = player.cities.reduce((sum, c) => sum + c.income, 0);
  const totalHp = player.cities.reduce((sum, c) => sum + c.health, 0);

  return (
    <div
      className={`border px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2 ${
        isTurn ? 'border-neutral-400 bg-neutral-900' : 'border-neutral-800 bg-neutral-900/60'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold text-sm">
          {label}: {player.username}
        </span>
        {isTurn && <span className="border border-neutral-500 px-1.5 py-0.5">[TURN]</span>}
        {player.endedDay && <span className="text-neutral-400">[ENDED DAY]</span>}
      </div>

      <div className="flex flex-wrap gap-3 text-neutral-300">
        <span>Base HP: {totalHp}</span>
        <span>
          ${player.money} (+${totalIncome}/d)
        </span>
        <span>PE: {player.peaceEnergy}</span>
        <span>IDR: {player.idr}%</span>
        <span>
          Heal: {player.healing}/{player.maxHealing}
        </span>
        {player.critRate > 0 && <span>Crit: {player.critRate}%</span>}
        {'inventoryCount' in player && <span>Hand: {player.inventoryCount}</span>}
      </div>
    </div>
  );
}