import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CharacterId } from '../../game/characters/characterTypes';
import { SquadProgressStore, type SquadLevelUpResult, type SquadProgress } from '../../services/SquadProgressStore';
import { SquadFormation } from './SquadFormation';

afterEach(cleanup);

function progress(overrides: Partial<SquadProgress> = {}): SquadProgress {
  return { ...new SquadProgressStore(null).load(), ...overrides };
}

function renderFormation(overrides: Partial<SquadProgress> = {}, onLevelUp = vi.fn<(id: CharacterId) => SquadLevelUpResult>()) {
  const props = { onLevelUp, onStart: vi.fn(), onBack: vi.fn() };
  render(<SquadFormation progress={progress(overrides)} stageNumber={3} {...props} />);
  return props;
}

const startButton = () => screen.getByRole('button', { name: /출발하기/ });
const slots = () => within(screen.getByRole('list', { name: '편성' })).getAllByRole('listitem').map((item) => item.textContent);

describe('SquadFormation', () => {
  it('starts from the last formation and departs with it in order', () => {
    const props = renderFormation();
    expect(screen.getByText('스테이지 3')).toBeInTheDocument();
    expect(slots()).toEqual(['린', '히요리', '메리']);
    expect(screen.getByRole('button', { name: '아오쿠모 린 편성 해제' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(startButton());
    expect(props.onStart).toHaveBeenCalledWith(['player-default', 'hanayo-hiyori', 'tokino-mary']);
  });

  it('needs exactly three heroes to depart and swaps one out for another', () => {
    const props = renderFormation();
    fireEvent.click(screen.getByRole('button', { name: '하나요 히요리 편성 해제' }));
    expect(startButton()).toBeDisabled();
    expect(slots()).toEqual(['린', '메리', '빈 자리']);
    fireEvent.click(screen.getByRole('button', { name: '시즈키 토아 편성' }));
    expect(startButton()).toBeEnabled();
    fireEvent.click(startButton());
    expect(props.onStart).toHaveBeenCalledWith(['player-default', 'tokino-mary', 'goth-student']);
  });

  it('asks to remove a hero before adding a fourth', () => {
    renderFormation();
    fireEvent.click(screen.getByRole('button', { name: '시즈키 토아 편성' }));
    expect(screen.getByText('이미 3명이 편성되었어요. 먼저 한 명을 빼 주세요.')).toBeInTheDocument();
    expect(slots()).toEqual(['린', '히요리', '메리']);
  });

  it('levels up a hero it can afford and reports the new level', () => {
    const heroes = { ...progress().heroes, 'player-default': { level: 1, shards: 5 } };
    const onLevelUp = vi.fn<(id: CharacterId) => SquadLevelUpResult>(() => ({
      ok: true, progress: progress({ heroes: { ...heroes, 'player-default': { level: 2, shards: 3 } } }),
    }));
    renderFormation({ coins: 100, heroes }, onLevelUp);
    expect(screen.getByRole('button', { name: '시즈키 토아 레벨업' })).toBeDisabled();
    const levelUp = screen.getByRole('button', { name: '아오쿠모 린 레벨업' });
    expect(levelUp).toHaveTextContent('레벨업 · 코인 100');
    fireEvent.click(levelUp);
    expect(onLevelUp).toHaveBeenCalledWith('player-default');
    expect(screen.getByText('아오쿠모 린 Lv2 달성!')).toBeInTheDocument();
  });

  it('disables level-ups without coins and shows MAX at level 10', () => {
    const heroes = { ...progress().heroes, 'tokino-mary': { level: 10, shards: 40 } };
    renderFormation({ coins: 0, heroes });
    expect(screen.getByRole('button', { name: '아오쿠모 린 레벨업' })).toBeDisabled();
    const maxed = screen.getByRole('button', { name: '토키노 메리 레벨업' });
    expect(maxed).toBeDisabled();
    expect(maxed).toHaveTextContent('MAX');
  });
});
