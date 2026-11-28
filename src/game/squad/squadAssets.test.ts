import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters/characterCatalog';
import {
  SQUAD_BIOME_STYLES, SQUAD_HERO_SHORT_NAMES, SQUAD_PROJECTILE_STYLES, getSquadBackFrames, getSquadShadowTexture,
} from './squadAssets';

const publicFile = (url: string) => path.join(process.cwd(), 'public', url);

describe('squad assets', () => {
  it('maps 8 run, 8 attack and 1 idle frame per character with unique texture keys', () => {
    const keys = new Set<string>();
    for (const { id } of CHARACTERS) {
      const frames = getSquadBackFrames(id);
      expect(frames['back-run']).toHaveLength(8);
      expect(frames['back-attack']).toHaveLength(8);
      expect(frames['back-idle']).toHaveLength(1);
      for (const frame of Object.values(frames).flat()) {
        expect(frame.url).toMatch(new RegExp(`^/assets/character/squad/${id}/back-(run|attack|idle)-\\d{2}\\.webp$`));
        keys.add(frame.textureKey);
      }
    }
    expect(keys.size).toBe(CHARACTERS.length * 17);
  });

  it('points at frame and shadow files that exist in public/', () => {
    for (const { id } of CHARACTERS) {
      for (const frame of Object.values(getSquadBackFrames(id)).flat()) expect(existsSync(publicFile(frame.url))).toBe(true);
      expect(existsSync(publicFile(getSquadShadowTexture(id).url))).toBe(true);
    }
  });

  it('defines a projectile style for every character and a road style for every stage theme', () => {
    for (const { id } of CHARACTERS) expect(SQUAD_PROJECTILE_STYLES[id]).toBeDefined();
    expect(Object.keys(SQUAD_BIOME_STYLES)).toEqual(['dawn-city', 'moonlit-forest', 'cloud-skyway']);
  });

  it('gives every hero a short name tag', () => {
    for (const { id } of CHARACTERS) expect(SQUAD_HERO_SHORT_NAMES[id]).toMatch(/\S/);
  });
});
