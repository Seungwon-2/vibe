import type { CharacterFrameRef, CharacterId } from '../characters/characterTypes';
import type { SquadBiomeId } from './squadTypes';

export type SquadBackAnimation = 'back-run' | 'back-attack' | 'back-idle';

const BACK_FRAME_COUNTS: Readonly<Record<SquadBackAnimation, number>> = { 'back-run': 8, 'back-attack': 8, 'back-idle': 1 };

/** Frames produced by scripts/build-squad-back-frames.mjs: 384x384, feet on row 360. */
export function getSquadBackFrames(characterId: CharacterId): Readonly<Record<SquadBackAnimation, readonly CharacterFrameRef[]>> {
  const frames = (animation: SquadBackAnimation) => Array.from({ length: BACK_FRAME_COUNTS[animation] }, (_, index) => ({
    textureKey: `${characterId}:squad:${animation}:${index + 1}`,
    url: `/assets/character/squad/${characterId}/${animation}-${String(index + 1).padStart(2, '0')}.webp`,
  }));
  return { 'back-run': frames('back-run'), 'back-attack': frames('back-attack'), 'back-idle': frames('back-idle') };
}

/** Front full-body roster art, tinted dark in the scene to become a shadow enemy or boss. */
export function getSquadShadowTexture(characterId: CharacterId): CharacterFrameRef {
  return { textureKey: `${characterId}:squad:shadow`, url: `/assets/character/selector-art/roster/${characterId}-full.webp` };
}

/** Name tags over the front-row heroes; same short names as the character select cards, kept here to avoid importing app code. */
export const SQUAD_HERO_SHORT_NAMES: Readonly<Record<CharacterId, string>> = Object.freeze({
  'player-default': '린', 'goth-student': '토아', 'cogane-rang': '랑', 'hanayo-hiyori': '히요리', 'tokino-mary': '메리',
});

export type SquadProjectileStyle = Readonly<{ kind: 'cloud' | 'pellet' | 'bell' | 'flame' | 'note'; color: number; accent: number }>;

export const SQUAD_PROJECTILE_STYLES: Readonly<Record<CharacterId, SquadProjectileStyle>> = Object.freeze({
  'player-default': { kind: 'cloud', color: 0xeaf3ff, accent: 0x6b9be0 },
  'goth-student': { kind: 'pellet', color: 0xb066e0, accent: 0x513661 },
  'cogane-rang': { kind: 'bell', color: 0xf0c050, accent: 0x8a5a20 },
  'hanayo-hiyori': { kind: 'flame', color: 0xff9ccf, accent: 0xffffff },
  'tokino-mary': { kind: 'note', color: 0x4f7f88, accent: 0xffffff },
});

export type SquadSectionStyle = Readonly<{ road: number; roadEdge: number; lane: number; rail: number }>;

export const SQUAD_BIOME_STYLES: Readonly<Record<SquadBiomeId, SquadSectionStyle>> = Object.freeze({
  'dawn-city': { road: 0x7d7f95, roadEdge: 0xf1e7f1, lane: 0xfff6ee, rail: 0xffc58f },
  'moonlit-forest': { road: 0x6f8a7f, roadEdge: 0xe6efe6, lane: 0xf4f7ed, rail: 0xf1d98e },
  'cloud-skyway': { road: 0xa9bcd6, roadEdge: 0xf7fbff, lane: 0xffffff, rail: 0xffe8a8 },
});
