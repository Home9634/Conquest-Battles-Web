import { OpponentPublicView, PlayerPublicView, RELICS } from '@conquest/shared';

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
      className={`border p-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
        isTurn ? 'border-neutral-400 bg-neutral-900' : 'border-neutral-800 bg-neutral-900/60'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold text-sm">{label}: {player.username}</span>
        {isTurn && <span className="border border-neutral-500 px-1.5 py-0.5">[TURN]</span>}
        {player.endedDay && <span className="text-neutral-400">[ENDED DAY]</span>}
      </div>

      <div className="flex flex-wrap gap-3 text-neutral-300">
        <span>HP: {totalHp}</span>
        <span>${player.money} (+${totalIncome}/day)</span>
        <span>PE: {player.peaceEnergy}</span>
        <span>IDR: {player.idr}%</span>
        <span>Heal: {player.healing}/{player.maxHealing}</span>
        {'inventoryCount' in player && <span>Hand: {player.inventoryCount}</span>}
        <span>
          Relics:{' '}
          {player.relics.length === 0
            ? 'none'
            : player.relics.map((r) => (
                <span key={r} title={RELICS[r].description} className="underline decoration-dotted mr-1.5">
                  {RELICS[r].name.replace('Relic of ', '')}
                </span>
              ))}
        </span>
      </div>
    </div>
  );
}