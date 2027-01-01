import { useState } from 'react';
import {
  CityPreviewDelta,
  ClientCityView,
  ClientTowerView,
  EFFECTS,
  EffectId,
  StarterCityColour,
  TOWERS,
  TowerId,
} from '@conquest/shared';
import { getCitySpriteUrl, TOWER_EMOJIS } from '../../assets/gameAssets';
import { TooltipData } from '../CursorTooltip';
import { SpriteImage } from '../SpriteImage';

interface Props {
  city: ClientCityView;
  isValidTarget: boolean;
  isHovered: boolean;
  expandAll: boolean;
  dropdownDirection?: 'up' | 'down';
  preview?: CityPreviewDelta;
  onSelect: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onTooltip: (tooltip: TooltipData | null) => void;
}

const EFFECT_ICONS: Partial<Record<EffectId, string>> = {
  vulnerable: '✨',
  purified: '🍼',
  shattered: '🧊',
  pulse: '🔮',
};

function groupConsecutiveDefences(towers: ClientTowerView[]) {
  const defences = towers.filter((t) => t.currentDefence !== undefined);
  const groups: { towerId: TowerId; count: number; totalDef: number }[] = [];

  for (const t of defences) {
    const last = groups[groups.length - 1];
    if (last && last.towerId === t.towerId) {
      last.count += 1;
      last.totalDef += t.currentDefence ?? 0;
    } else {
      groups.push({
        towerId: t.towerId,
        count: 1,
        totalDef: t.currentDefence ?? 0,
      });
    }
  }
  return groups;
}

function groupEconomyTowers(towers: ClientTowerView[]) {
  const counts = new Map<TowerId, { count: number; totalIncome: number }>();
  for (const t of towers) {
    if (t.currentDefence !== undefined) continue;
    const prev = counts.get(t.towerId) ?? { count: 0, totalIncome: 0 };
    prev.count += 1;
    prev.totalIncome += t.computedIncome ?? 0;
    counts.set(t.towerId, prev);
  }
  return Array.from(counts.entries());
}

export function CityCard({
  city,
  isValidTarget,
  isHovered,
  expandAll,
  dropdownDirection = 'down',
  preview,
  onSelect,
  onHoverStart,
  onHoverEnd,
  onTooltip,
}: Props) {
  const [localHover, setLocalHover] = useState(false);

  const dead = city.health <= 0;
  const totalDefence = city.towers.reduce((sum, t) => sum + (t.currentDefence ?? 0), 0);
  const defGroups = groupConsecutiveDefences(city.towers);
  const ecoGroups = groupEconomyTowers(city.towers);
  const activeEffects = (Object.keys(city.effects) as EffectId[]).filter(
    (eff) => city.effects[eff] > 0
  );

  const showDropdown = !dead && (expandAll || localHover || isHovered || !!preview);

  return (
    <div
      onClick={() => isValidTarget && onSelect()}
      onMouseEnter={() => {
        setLocalHover(true);
        if (isValidTarget) onHoverStart();
      }}
      onMouseLeave={() => {
        setLocalHover(false);
        onHoverEnd();
        onTooltip(null);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        onHoverEnd();
        onTooltip(null);
      }}
      onDragOver={(e) => {
        if (isValidTarget) {
          e.preventDefault();
          onHoverStart();
        }
      }}
      onDrop={(e) => {
        if (isValidTarget) {
          e.preventDefault();
          onSelect();
        }
      }}
     className={`relative border p-2.5 text-xs flex flex-col gap-2 transition-colors ${dead
          ? 'border-neutral-900 bg-neutral-950 opacity-40'
          : isHovered || preview
            ? 'border-neutral-200 bg-neutral-800/90 cursor-pointer'
            : isValidTarget
              ? 'border-neutral-500 bg-neutral-900 hover:bg-neutral-800 cursor-pointer'
              : 'border-neutral-800 bg-neutral-900'
        }`}
    >
      {/* Top Row: Sprite + Name + Income */}
      <div className="flex items-center gap-2.5">
        <SpriteImage
          src={getCitySpriteUrl(city.id as StarterCityColour)}
          alt={city.name}
          fallback={city.name}
          className="w-10 h-10 shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-baseline">
            <span className="font-semibold text-sm truncate">{city.name}</span>
            <span className="text-neutral-300 text-[13px]">+${city.income}/d</span>
          </div>
          <div className="flex justify-between text-[13px] text-neutral-400">
            <span>
              {city.health}/{city.maxHealth} HP
            </span>
            <span>{totalDefence} Def</span>
          </div>
        </div>
      </div>

      {/* Compact Always-Visible Badges */}
      <div className="space-y-1">
        {defGroups.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {defGroups.map((g, idx) => (
              <span
                key={`${g.towerId}-${idx}`}
                className="border border-neutral-700 bg-neutral-950 px-1.5 py-0.5 text-xs"
              >
                {TOWER_EMOJIS[g.towerId]}
                {g.count > 1 ? `×${g.count}` : ''} {g.totalDef}D
              </span>
            ))}
          </div>
        )}

        {(ecoGroups.length > 0 || activeEffects.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div className="flex flex-wrap gap-1">
              {ecoGroups.map(([towerId, info]) => (
                <span
                  key={towerId}
                  className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-[13px] text-neutral-300"
                >
                  {TOWER_EMOJIS[towerId]}
                  {info.count > 1 ? `×${info.count}` : ''} +${info.totalIncome}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              {activeEffects.map((eff) => (
                <span
                  key={eff}
                  onMouseMove={(e) =>
                    onTooltip({
                      x: e.clientX,
                      y: e.clientY,
                      title: `${EFFECTS[eff].name} (x${city.effects[eff]})`,
                      body: EFFECTS[eff].description,
                    })
                  }
                  onMouseLeave={() => onTooltip(null)}
                  className="border border-neutral-700 bg-neutral-950 px-1.5 py-0.5 text-xs"
                >
                  {EFFECT_ICONS[eff] ?? EFFECTS[eff].name}×{city.effects[eff]}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Floating Itemized Breakdown Dropdown */}
      {showDropdown && (city.towers.length > 0 || activeEffects.length > 0 || preview) && (
        <div
          className={`absolute left-0 right-0 z-30 border border-neutral-600 bg-neutral-950/95 p-2 shadow-xl space-y-1.5 text-sm ${dropdownDirection === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'
            }`}
        >          {preview && (
          <div className="border-b border-neutral-800 pb-1.5 space-y-0.5 text-neutral-100">
            <div className="font-semibold text-amber-300">Preview Impact</div>
            {preview.healthBefore !== preview.healthAfter && (
              <div>
                HP: {preview.healthBefore} → {preview.healthAfter} (
                {preview.healthAfter - preview.healthBefore})
                {preview.healthAfter === 0 ? ' [LETHAL]' : ''}
              </div>
            )}
            {preview.defenceBefore !== preview.defenceAfter && (
              <div>
                Def: {preview.defenceBefore} → {preview.defenceAfter} (
                {preview.defenceAfter > preview.defenceBefore ? '+' : ''}
                {preview.defenceAfter - preview.defenceBefore})
              </div>
            )}
            {preview.incomeBefore !== preview.incomeAfter && (
              <div>
                Income: ${preview.incomeBefore} → ${preview.incomeAfter}
              </div>
            )}
            {preview.shieldsBroken.length > 0 && (
              <div className="text-red-300">Breaks: {preview.shieldsBroken.join(', ')}</div>
            )}
            {preview.effectsAdded.length > 0 && (
              <div>Effects: {preview.effectsAdded.join(', ')}</div>
            )}
            {preview.customNotes?.map((note, idx) => (
                <div key={idx}>{note}</div>
              ))}
          </div>
        )}

          {city.towers.length > 0 && (
            <div className="space-y-0.5">
              <div className="text-xs uppercase text-neutral-500">Placed Towers</div>
              {city.towers.map((t) => (
                <div key={t.id} className="flex justify-between text-neutral-300">
                  <span>
                    {TOWER_EMOJIS[t.towerId]} {TOWERS[t.towerId].name}
                  </span>
                  <span>
                    {t.currentDefence !== undefined
                      ? `${t.currentDefence}/${t.computedDefence ?? t.currentDefence} Def`
                      : t.computedIncome !== undefined
                        ? `+$${t.computedIncome}/d${t.computedHealing ? ` · +${t.computedHealing}H` : ''}`
                        : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeEffects.length > 0 && (
            <div className="border-t border-neutral-800 pt-1 space-y-0.5 text-neutral-300">
              {activeEffects.map((eff) => (
                <div key={eff} className="flex justify-between">
                  <span>
                    {EFFECT_ICONS[eff] ?? ''} {EFFECTS[eff].name}
                  </span>
                  <span>x{city.effects[eff]}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}