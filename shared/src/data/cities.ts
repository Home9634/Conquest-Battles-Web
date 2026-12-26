import { StarterCityColour } from '../types/game.js';

export interface CityDefinition {
  colour: StarterCityColour;
  name: string;
  baseHealth: number;
  baseIncome: number;
}

export const CITIES: Record<StarterCityColour, CityDefinition> = {
  red: { colour: 'red', name: 'Red', baseHealth: 1000, baseIncome: 400 },
  green: { colour: 'green', name: 'Green', baseHealth: 900, baseIncome: 450 },
  yellow: { colour: 'yellow', name: 'Yellow', baseHealth: 800, baseIncome: 500 },
  pink: { colour: 'pink', name: 'Pink', baseHealth: 700, baseIncome: 550 },
  blue: { colour: 'blue', name: 'Blue', baseHealth: 600, baseIncome: 600 },
};

export const ALL_CITY_COLOURS: StarterCityColour[] = ['red', 'green', 'yellow', 'pink', 'blue'];