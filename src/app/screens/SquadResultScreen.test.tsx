import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SquadResult } from '../../game/squad/squadTypes';
import { SquadProgressStore, type SquadSettlement } from '../../services/SquadProgressStore';
import { SquadResultScreen } from './SquadResultScreen';

const VICTORY: SquadResult = {
  heroes: ['player-default', 'hanayo-hiyori', 'tokino-mary'], stageNumber: 1, outcome: 'victory', remainingUnits: 42,
  elapsedMs: 58_000, sectionReached: 1, bossesDefeated: 1, enemiesDefeated: 60, finishedAtIso: '2026-11-28T00:00:00.000Z',
};
const DEFEAT: SquadResult = { ...VICTORY, stageNumber: 4, outcome: 'defeat', remainingUnits: 0, bossesDefeated: 0 };
const BEST = { remainingUnits: 42, clearTimeMs: 58_000, finishedAtIso: VICTORY.finishedAtIso };

function settlement(overrides: Partial<SquadSettlement> = {}): SquadSettlement {
  return {
    rewards: { coins: 100, shards: { 'player-default': 5, 'hanayo-hiyori': 5, 'tokino-mary': 5 }, firstClear: true },
    isNewBest: true, best: BEST, newlyUnlockedStage: 2, progress: new SquadProgressStore(null).load(), alreadySettled: false,
    ...overrides,
  };
}

function renderResult(result: SquadResult, settled: SquadSettlement, onNextStage: (() => void) | null = vi.fn()) {
  const props = { onNextStage, onRetry: vi.fn(), onChangeFormation: vi.fn(), onStageSelect: vi.fn() };
  render(<SquadResultScreen result={result} settlement={settled} {...props} />);
  return props;
}

afterEach(cleanup);

describe('SquadResultScreen', () => {
  it('celebrates a first clear with its rewards, unlock and next-stage button', () => {
    const props = renderResult(VICTORY, settlement());
    expect(screen.getByText('FIRST CLEAR')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '스테이지 1 돌파!' })).toBeInTheDocument();
    expect(screen.getByText('명 생존').parentElement).toHaveTextContent('42명 생존');
    expect(screen.getByText('별빛 코인 +100')).toBeInTheDocument();
    expect(screen.getByText('린 조각 +5')).toBeInTheDocument();
    expect(screen.getByText('메리 조각 +5')).toBeInTheDocument();
    expect(screen.getByText('스테이지 2 해금!')).toBeInTheDocument();
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByText('42명 · 0:58')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /다음 스테이지/ }));
    expect(props.onNextStage).toHaveBeenCalledOnce();
  });

  it('marks a repeat clear as a new best or a plain clear', () => {
    renderResult(VICTORY, settlement({ rewards: { coins: 50, shards: {}, firstClear: false }, newlyUnlockedStage: null }));
    expect(screen.getByText('NEW BEST')).toBeInTheDocument();
    expect(screen.getByText('이 스테이지의 새 최고 기록이에요!')).toBeInTheDocument();
    cleanup();
    renderResult(VICTORY, settlement({ rewards: { coins: 50, shards: {}, firstClear: false }, isNewBest: false, newlyUnlockedStage: null }));
    expect(screen.getByText('STAGE CLEAR')).toBeInTheDocument();
    expect(screen.queryByText(/해금!/)).not.toBeInTheDocument();
  });

  it('offers no next stage after the final stage', () => {
    renderResult({ ...VICTORY, stageNumber: 10, bossesDefeated: 3 }, settlement({ newlyUnlockedStage: null }), null);
    expect(screen.getByRole('heading', { name: '스테이지 10 돌파!' })).toBeInTheDocument();
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /다음 스테이지/ })).not.toBeInTheDocument();
  });

  it('shows a defeat with the consolation coins only', () => {
    renderResult(DEFEAT, settlement({
      rewards: { coins: 60, shards: {}, firstClear: false }, isNewBest: false, best: null, newlyUnlockedStage: null,
    }), null);
    expect(screen.getByText('SQUAD DOWN')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '부대가 전멸했어요' })).toBeInTheDocument();
    expect(screen.getByText('실패', { exact: false }).parentElement).toHaveTextContent('스테이지 4 실패');
    expect(screen.getByText('별빛 코인 +60')).toBeInTheDocument();
    expect(screen.queryByText(/조각/)).not.toBeInTheDocument();
    expect(screen.getByText('아직 없음')).toBeInTheDocument();
  });

  it('routes retry, formation change and stage select', () => {
    const props = renderResult(DEFEAT, settlement({ isNewBest: false, newlyUnlockedStage: null }), null);
    fireEvent.click(screen.getByRole('button', { name: '다시 도전' }));
    fireEvent.click(screen.getByRole('button', { name: '편성 변경' }));
    fireEvent.click(screen.getByRole('button', { name: '스테이지 선택' }));
    expect(props.onRetry).toHaveBeenCalledOnce();
    expect(props.onChangeFormation).toHaveBeenCalledOnce();
    expect(props.onStageSelect).toHaveBeenCalledOnce();
  });
});
