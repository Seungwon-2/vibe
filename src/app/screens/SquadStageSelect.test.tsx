import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SquadProgressStore, type SquadProgress } from '../../services/SquadProgressStore';
import { SquadStageSelect } from './SquadStageSelect';

afterEach(cleanup);

function progress(overrides: Partial<SquadProgress> = {}): SquadProgress {
  return { ...new SquadProgressStore(null).load(), ...overrides };
}

function renderStages(overrides: Partial<SquadProgress> = {}, selectedStage = 1) {
  const props = { onSelect: vi.fn(), onNext: vi.fn(), onBack: vi.fn() };
  render(<SquadStageSelect progress={progress(overrides)} selectedStage={selectedStage} {...props} />);
  return props;
}

const stageButtons = () => within(screen.getByRole('group', { name: '스테이지' })).getAllByRole('button');

describe('SquadStageSelect', () => {
  it('lists ten stages and locks the ones past the unlocked stage', () => {
    renderStages({ unlockedStage: 3, coins: 1250 });
    const buttons = stageButtons();
    expect(buttons).toHaveLength(10);
    expect(buttons.slice(0, 3).every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
    expect(buttons.slice(3).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByText('별빛 코인 1,250')).toBeInTheDocument();
    expect(buttons[9]).toHaveTextContent('최종 · 3구간');
    expect(buttons[3]).toHaveTextContent('달빛 숲길');
  });

  it('shows the best soldiers left on cleared stages', () => {
    renderStages({
      unlockedStage: 2, clearedStages: [1],
      stageBest: { 1: { remainingUnits: 42, clearTimeMs: 58_000, finishedAtIso: '2026-11-28T10:00:00.000Z' } },
    });
    expect(stageButtons()[0]).toHaveTextContent('✓ 최고 42명');
    expect(stageButtons()[1]).toHaveTextContent('도전 가능');
    expect(stageButtons()[2]).toHaveTextContent('잠김');
  });

  it('selects a stage and moves on to the formation or back to mode select', () => {
    const props = renderStages({ unlockedStage: 2 }, 2);
    expect(stageButtons()[1]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(stageButtons()[0]);
    expect(props.onSelect).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: /편성하기/ }));
    expect(props.onNext).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /모드 선택으로/ }));
    expect(props.onBack).toHaveBeenCalledOnce();
  });
});
