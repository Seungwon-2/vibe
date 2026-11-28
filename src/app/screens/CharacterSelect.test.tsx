import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CharacterSelect } from './CharacterSelect';
import { getCharacter } from '../../game/characters/characterCatalog';
import { getCharacterDetailAnimations } from '../../game/characters/characterDetailMotion';
import { getCharacterPassive } from '../../game/characters/characterAbilities';

const order = ['player-default', 'goth-student', 'cogane-rang', 'hanayo-hiyori', 'tokino-mary'] as const;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CharacterSelect', () => {
  it('shows five face cards followed by ten non-interactive silhouettes', () => {
    render(<CharacterSelect selectedCharacterId="player-default" onConfirm={vi.fn()} onBack={vi.fn()} />);
    const roster = screen.getByRole('group', { name: '플레이할 캐릭터' });
    const cards = within(roster).getAllByRole('button');
    expect(cards).toHaveLength(5);
    const upcoming = [...roster.querySelectorAll('[data-grid-slot][aria-hidden="true"]')];
    expect(upcoming).toHaveLength(10);
    for (const [index, slot] of upcoming.entries()) {
      expect(slot).toHaveTextContent('???');
      expect(slot.querySelector('img')).toHaveAttribute('src', `/assets/character/selector-art/roster/upcoming-${index + 1}.webp`);
    }
    for (const [index, id] of order.entries()) {
      expect(cards[index]).toBeEnabled();
      expect(cards[index]).toHaveAccessibleName(getCharacter(id).displayName);
      expect(cards[index].querySelector('img')).toHaveAttribute('src', `/assets/character/selector-art/roster/${id}-face.webp`);
    }
  });

  it('plays the full victory sequence once and holds its final pose', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(<CharacterSelect selectedCharacterId="player-default"
      onConfirm={onConfirm} onBack={vi.fn()} />);
    const hiyori = screen.getByRole('button', { name: '하나요 히요리' });
    fireEvent.click(hiyori);
    expect(hiyori).toHaveAttribute('aria-pressed', 'true');
    const detail = screen.getByRole('region', { name: '하나요 히요리' });
    const passive = getCharacterPassive('hanayo-hiyori');
    const { qualityAnimationFps } = getCharacter('hanayo-hiyori');
    const victoryFrames = getCharacterDetailAnimations('hanayo-hiyori').victory ?? [];
    expect(victoryFrames).toHaveLength(6);
    const preview = within(detail).getByTestId('character-preview-hanayo-hiyori');
    expect(preview).toHaveAttribute('data-animation', 'victory');
    expect(preview).toHaveAttribute('src', victoryFrames[0].url);
    const normalFrameMs = 1000 / qualityAnimationFps.victory;
    const previewFrameMs = normalFrameMs / 0.8;
    act(() => vi.advanceTimersByTime(normalFrameMs));
    expect(preview).toHaveAttribute('src', victoryFrames[0].url);
    act(() => vi.advanceTimersByTime(previewFrameMs - normalFrameMs));
    expect(preview).toHaveAttribute('src', victoryFrames[1].url);
    for (const frame of victoryFrames.slice(2)) {
      act(() => vi.advanceTimersByTime(previewFrameMs));
      expect(preview).toHaveAttribute('src', frame.url);
    }
    act(() => vi.advanceTimersByTime(2000));
    expect(preview).toHaveAttribute('src', victoryFrames.at(-1)?.url);
    expect(within(detail).getByText(passive.name)).toBeInTheDocument();
    expect(within(detail).getByText(passive.effectLabel)).toBeInTheDocument();
    expect(detail.querySelector('.character-ability-icon')).toHaveAttribute('data-icon', passive.icon);
    fireEvent.click(within(detail).getByRole('button', { name: '달리기 시작' }));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith('hanayo-hiyori');
    fireEvent.click(screen.getByRole('button', { name: '아오쿠모 린' }));
    fireEvent.click(hiyori);
    expect(screen.getByTestId('character-preview-hanayo-hiyori')).toHaveAttribute('src', victoryFrames[0].url);
  });

  it('keeps arrows separate from selection and exposes the menu and shop actions', () => {
    const onBack = vi.fn();
    const onShop = vi.fn();
    render(<CharacterSelect selectedCharacterId="player-default" onConfirm={vi.fn()} onBack={onBack} onShop={onShop} />);
    const rin = screen.getByRole('button', { name: '아오쿠모 린' });
    const toa = screen.getByRole('button', { name: '시즈키 토아' });
    rin.focus();
    fireEvent.keyDown(rin, { key: 'ArrowRight' });
    expect(toa).toHaveFocus();
    expect(rin).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '← 타이틀로' }));
    fireEvent.click(screen.getByRole('button', { name: '코인 상점' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(onShop).toHaveBeenCalledOnce();
  });
});
