import {
  ClientCityView,
  ClientTowerView,
  OpponentPublicView,
  PlayerPublicView,
  RELICS,
  RelicId,
} from '@conquest/shared';
import { getRelicSpriteUrl } from '../../assets/gameAssets';
import { TooltipData } from '../CursorTooltip';
import { SpriteImage } from '../SpriteImage';

interface Props {
  title: string;
  player: PlayerPublicView | OpponentPublicView;
  opponentCities: ClientCityView[];
  day: number;
  onTooltip: (tooltip: TooltipData | null) => void;
}

function getRelicCounterLabel(
  relicId: RelicId,
  player: PlayerPublicView | OpponentPublicView,
  opponentCities: ClientCityView[],
  day: number
): string | null {
  switch (relicId) {
    case 'smoke':
      return `${player.relicCounters.smoke ?? 0}/2`;
    case 'ruin': {
      const n = player.relicCounters.ruin ?? 0;
      return `${n * 10}%|${n * 4}%`;
    }
    case 'winter': {
      const totalDef = player.cities
        .filter((c) => c.health > 0)
        .reduce((sum, c) => sum + c.towers.reduce((s, t) => s + (t.currentDefence ?? 0), 0), 0);
      return `+${Math.min(40, Math.ceil(totalDef * 0.02))}%`;
    }
    case 'tranquility': {
      const kills = opponentCities.filter((c) => c.countsForElimination && c.health <= 0).length;
      return `+${Math.max(0, 10 - kills)}%`;
    }
    default: {
      // Handles optional/newly added relics like growth, cleansing, glitching safely
      const id = relicId as string;
      if (id === 'growth') {
        const invCount =
          'inventory' in player
            ? (player.inventory as ClientTowerView[]).filter((t) => t.towerId === 'beanstalk').length
            : 0;
        const boardCount = player.cities
          .filter((c) => c.health > 0)
          .reduce((s, c) => s + c.towers.filter((t) => t.towerId === 'beanstalk').length, 0);
        return `+${Math.min(5, invCount + boardCount) * 10}%`;
      }
      if (id === 'cleansing') {
        return `+${Math.min(60, player.peaceEnergy * 3)}%`;
      }
      if (id === 'glitching') {
        return player.relicCounters[relicId] === day ? 'Used' : 'Ready';
      }
      return null;
    }
  }
}

export function RelicStrip({ title, player, opponentCities, day, onTooltip }: Props) {
  return (
    <section className="border border-neutral-800 bg-neutral-900 p-2.5 space-y-1.5 text-xs">
      <div className="text-[11px] font-medium text-neutral-400">{title}</div>
      {player.relics.length === 0 ? (
        <div className="text-neutral-500">None</div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {player.relics.map((relicId) => {
            const relic = RELICS[relicId];
            if (!relic) return null;
            const counter = getRelicCounterLabel(relicId, player, opponentCities, day);

            return (
              <div
                key={relicId}
                onMouseMove={(e) =>
                  onTooltip({
                    x: e.clientX,
                    y: e.clientY,
                    title: relic.name,
                    subtitle: relic.region,
                    body: relic.description,
                  })
                }
                onMouseLeave={() => onTooltip(null)}
                className="border border-neutral-700 bg-neutral-950 px-2 py-1 flex items-center gap-1.5"
              >
                <SpriteImage
                  src={getRelicSpriteUrl(relicId)}
                  alt={relic.name}
                  fallback={relic.name.replace('Relic of ', '').slice(0, 4)}
                  className="w-6 h-6 shrink-0"
                />
                <span className="font-medium">{relic.name.replace('Relic of ', '')}</span>
                {counter && <span className="text-neutral-400 font-mono">{`{${counter}}`}</span>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}