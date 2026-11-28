import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAYER_PROFILE, LocalPlayerProfileStore } from './LocalPlayerProfileStore';
import { equipCosmetic } from './CosmeticService';

describe('equipCosmetic', () => {
  it('equips an owned trail to Toa when loading a legacy profile', () => {
    const profile = { ...DEFAULT_PLAYER_PROFILE, unlockedCharacterIds: ['player-default'],
      unlockedCosmeticIds: ['trail-cloud'], walletCoins: 35 };
    const store = new LocalPlayerProfileStore({
      getItem: () => JSON.stringify({ version: 1, profile }),
      setItem: () => undefined,
    });

    expect(store.load().unlockedCharacterIds).toEqual(DEFAULT_PLAYER_PROFILE.unlockedCharacterIds);
    expect(equipCosmetic(store, 'goth-student', 'trail-cloud')).toEqual({ ok: true });
    expect(store.load().equippedCosmeticIdsByCharacter['goth-student']).toContain('trail-cloud');
    expect(store.load().walletCoins).toBe(35);
  });

  it('still equips an owned cosmetic to an unlocked compatible character', () => {
    const store = new LocalPlayerProfileStore(null);
    store.save({ ...DEFAULT_PLAYER_PROFILE, unlockedCosmeticIds: ['trail-cloud'] });

    expect(equipCosmetic(store, 'player-default', 'trail-cloud')).toEqual({ ok: true });
    expect(store.load().equippedCosmeticIdsByCharacter['player-default']).toContain('trail-cloud');
  });

  it('preserves ownership and compatibility checks for unlocked characters', () => {
    const store = new LocalPlayerProfileStore(null);

    expect(equipCosmetic(store, 'player-default', 'trail-cloud')).toEqual({ ok: false, reason: 'not-owned' });
    store.save({ ...DEFAULT_PLAYER_PROFILE, unlockedCosmeticIds: ['skin-rin-winter'] });
    expect(equipCosmetic(store, 'player-default', 'skin-rin-winter')).toEqual({ ok: false, reason: 'unavailable' });
  });
});
