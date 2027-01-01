import { RelicId, StarterCityColour, TowerId } from '@conquest/shared';

export function getCitySpriteUrl(colour: StarterCityColour): string {
  return `/assets/cities/${colour}.png`;
}

export function getRelicSpriteUrl(relicId: RelicId): string {
  return `/assets/relics/${relicId}.png`;
}

export const TOWER_EMOJIS: Record<TowerId, string> = {
  booster: '➕',
  gun: '🔫',
  forcefield: '🔋',
  cannon: '💣',
  wall: '🧱',
  axe: '🪓',
  beanstalk: '🌱',
  generator: '🌊',
  orb: '🔮',
  purifier: '🪷',
  garden: '💐',
  spear: '🗡️',
  mirage: '🏜️',
  flicker: '🌟',
  sunburst: '☀️',
  paintball: '🖌️',
  castle: '🏰',
  dam: '🦫',
  bridge: '🌉',
  flag: '⛰️',
};