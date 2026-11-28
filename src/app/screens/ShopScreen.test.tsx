import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLAYER_PROFILE } from '../../services/LocalPlayerProfileStore';
import { ShopScreen } from './ShopScreen';

describe('ShopScreen character picker', () => {
  it('lists all five runners and keeps the initial selection for a legacy profile', () => {
    const { container } = render(<ShopScreen
      profile={{ ...DEFAULT_PLAYER_PROFILE, unlockedCharacterIds: ['player-default'] }}
      initialCharacterId="goth-student"
      onBack={vi.fn()}
      onPurchase={vi.fn()}
      onEquip={vi.fn()}
      onUnequip={vi.fn()}
    />);

    const picker = container.querySelector('.shop-toolbar select')!;
    expect(picker).toHaveValue('goth-student');
    expect([...picker.querySelectorAll('option')].map((option) => option.value)).toEqual([
      'player-default', 'goth-student', 'cogane-rang', 'hanayo-hiyori', 'tokino-mary',
    ]);
  });

  it('allows equipping an owned cosmetic to an unlocked character', () => {
    const onEquip = vi.fn(() => true);
    const { container } = render(<ShopScreen
      profile={{ ...DEFAULT_PLAYER_PROFILE, unlockedCosmeticIds: ['trail-cloud'] }}
      initialCharacterId="player-default"
      onBack={vi.fn()}
      onPurchase={vi.fn()}
      onEquip={onEquip}
      onUnequip={vi.fn()}
    />);

    fireEvent.change(container.querySelector('.shop-toolbar select')!, { target: { value: 'hanayo-hiyori' } });
    const ownedItem = container.querySelector('.shop-item');
    const equipButton = ownedItem?.querySelector('button');
    expect(equipButton).not.toBeNull();
    fireEvent.click(equipButton!);
    expect(onEquip).toHaveBeenCalledWith('hanayo-hiyori', 'trail-cloud');
  });
});
