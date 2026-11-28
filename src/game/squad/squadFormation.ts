import { SQUAD_CONFIG } from './squadConfig';

export type FormationOffset = Readonly<{ dx: number; dz: number }>;

export const GOLDEN_ANGLE_RAD = 2.399963229728653;

/** Front-row hero positions for slots 0, 1, 2, relative to the squad centre (z grows forward). */
export const HERO_OFFSETS: readonly FormationOffset[] = Object.freeze([
  Object.freeze({ dx: -0.9, dz: 1.1 }), Object.freeze({ dx: 0, dz: 1.4 }), Object.freeze({ dx: 0.9, dz: 1.1 }),
]);

function drawnUnits(units: number): number {
  return Math.max(0, Math.min(Math.floor(units), SQUAD_CONFIG.drawnUnitCap));
}

/** Lateral radius of the drawn squad; units beyond the drawn cap do not widen it. */
export function getFormationRadius(units: number): number {
  return SQUAD_CONFIG.formationSpacingM * Math.sqrt(Math.max(0, drawnUnits(units) - 1)) + SQUAD_CONFIG.formationBaseRadiusM;
}

/** Leader first, then a golden-angle sunflower of clones packed behind them. */
export function getFormationOffsets(units: number): FormationOffset[] {
  const count = drawnUnits(units);
  const offsets: FormationOffset[] = [];
  for (let index = 0; index < count; index += 1) {
    if (index === 0) {
      offsets.push({ dx: 0, dz: SQUAD_CONFIG.leaderLeadM });
      continue;
    }
    const radius = SQUAD_CONFIG.formationSpacingM * Math.sqrt(index);
    const angle = index * GOLDEN_ANGLE_RAD;
    offsets.push({ dx: radius * Math.cos(angle), dz: radius * Math.sin(angle) * 0.75 - 0.6 });
  }
  return offsets;
}
