import { CityPreviewDelta, ClientCityView, EFFECTS, EffectId, TOWERS } from '@conquest/shared';

interface Props {
  city: ClientCityView;
  owner: 'you' | 'opponent';
  isValidTarget: boolean;
  isHovered: boolean;
  preview?: CityPreviewDelta;
  onSelect: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
}

export function CityCard({
  city,
  isValidTarget,
  isHovered,
  preview,
  onSelect,
  onHoverStart,
  onHoverEnd,
}: Props) {
  const dead = city.health <= 0;
  const totalDefence = city.towers.reduce((sum, t) => sum + (t.currentDefence ?? 0), 0);

  return (
    <div
      onClick={() => isValidTarget && onSelect()}
      onMouseEnter={() => isValidTarget && onHoverStart()}
      onMouseLeave={() => onHoverEnd()}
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
      className={`border p-3 text-xs space-y-2 transition-colors ${
        dead
          ? 'border-neutral-900 bg-neutral-950 opacity-45'
          : isHovered
          ? 'border-neutral-200 bg-neutral-800 cursor-pointer'
          : isValidTarget
          ? 'border-neutral-500 bg-neutral-900 hover:bg-neutral-800 cursor-pointer'
          : 'border-neutral-800 bg-neutral-900'
      }`}
    >
      <div className="flex justify-between items-center text-sm font-medium">
        <span>{city.name}</span>
        <span>
          {city.health}/{city.maxHealth} HP
        </span>
      </div>

      <div className="flex justify-between text-neutral-400">
        <span>Def: {totalDefence}</span>
        <span>${city.income}/day</span>
      </div>

      {/* Placed towers */}
      {city.towers.length > 0 && (
        <div className="border-t border-neutral-800 pt-1.5 space-y-0.5 text-neutral-300">
          {city.towers.map((t) => (
            <div key={t.id} className="flex justify-between">
              <span>{TOWERS[t.towerId].name}</span>
              <span>
                {t.currentDefence !== undefined
                  ? `${t.currentDefence} Def`
                  : t.computedIncome !== undefined
                  ? `+$${t.computedIncome}`
                  : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Effects */}
      <div className="flex flex-wrap gap-1">
        {(Object.keys(city.effects) as EffectId[]).map((eff) => {
          const stacks = city.effects[eff];
          if (!stacks) return null;
          return (
            <span
              key={eff}
              title={EFFECTS[eff].description}
              className="border border-neutral-700 px-1.5 py-0.5 text-neutral-300"
            >
              {EFFECTS[eff].name} x{stacks}
            </span>
          );
        })}
      </div>

      {/* Live Preview Delta */}
      {preview && (
        <div className="border border-neutral-500 bg-neutral-950 p-1.5 space-y-0.5 text-neutral-200">
          <div className="font-semibold">Preview Impact:</div>
          {preview.healthBefore !== preview.healthAfter && (
            <div>
              HP: {preview.healthBefore} -&gt; {preview.healthAfter} (
              {preview.healthAfter - preview.healthBefore})
              {preview.healthAfter === 0 ? ' [LETHAL]' : ''}
            </div>
          )}
          {preview.defenceBefore !== preview.defenceAfter && (
            <div>
              Def: {preview.defenceBefore} -&gt; {preview.defenceAfter} (
              {preview.defenceAfter > preview.defenceBefore ? '+' : ''}
              {preview.defenceAfter - preview.defenceBefore})
            </div>
          )}
          {preview.incomeBefore !== preview.incomeAfter && (
            <div>
              Income: ${preview.incomeBefore} -&gt; ${preview.incomeAfter}
            </div>
          )}
          {preview.shieldsBroken.length > 0 && (
            <div>Breaks: {preview.shieldsBroken.join(', ')}</div>
          )}
          {preview.effectsAdded.length > 0 && (
            <div>Effects: {preview.effectsAdded.join(', ')}</div>
          )}
        </div>
      )}
    </div>
  );
}