import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SquadResult } from '../../game/squad/squadTypes';
import { SquadResultScreen } from './SquadResultScreen';

const VICTORY: SquadResult = {
  heroes: ['player-default', 'hanayo-hiyori', 'tokino-mary'], stageNumber: 10, outcome: 'victory', remainingUnits: 42, elapsedMs: 179_800,
  sectionReached: 3, bossesDefeated: 3, enemiesDefeated: 300, finishedAtIso: '2026-11-27T00:00:00.000Z',
};
const DEFEAT: SquadResult = { ...VICTORY, outcome: 'defeat', remainingUnits: 0, elapsedMs: 70_000, sectionReached: 2, bossesDefeated: 1 };

afterEach(cleanup);

describe('SquadResultScreen', () => {
  it('celebrates a new best clear', () => {
    const best = { remainingUnits: 42, clearTimeMs: 179_800, finishedAtIso: VICTORY.finishedAtIso };
    render(<SquadResultScreen result={VICTORY} decision={{ isNewBest: true, best, previous: null }}
      onRetry={vi.fn()} onChooseCharacter={vi.fn()} onModeSelect={vi.fn()} />);
    expect(screen.getByText('NEW BEST')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '분신 대행진 돌파!' })).toBeInTheDocument();
    expect(screen.getByText('명 생존').parentElement).toHaveTextContent('42명 생존');
    expect(screen.getByText('이 캐릭터의 새 최고 기록이에요!')).toBeInTheDocument();
    expect(screen.getByText('42명 · 2:59')).toBeInTheDocument();
  });

  it('shows where the squad fell and that there is no record yet', () => {
    render(<SquadResultScreen result={DEFEAT} decision={{ isNewBest: false, best: null, previous: null }}
      onRetry={vi.fn()} onChooseCharacter={vi.fn()} onModeSelect={vi.fn()} />);
    expect(screen.getByText('SQUAD DOWN')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '부대가 전멸했어요' })).toBeInTheDocument();
    expect(screen.getByText('구간에서 멈춤').parentElement).toHaveTextContent('2구간에서 멈춤');
    expect(screen.getByText('아직 없음')).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('routes the three actions', () => {
    const props = { onRetry: vi.fn(), onChooseCharacter: vi.fn(), onModeSelect: vi.fn() };
    render(<SquadResultScreen result={DEFEAT} decision={{ isNewBest: false, best: null, previous: null }} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: '같은 캐릭터로 다시 출발' }));
    fireEvent.click(screen.getByRole('button', { name: '캐릭터 선택' }));
    fireEvent.click(screen.getByRole('button', { name: '모드 선택으로' }));
    expect(props.onRetry).toHaveBeenCalledOnce();
    expect(props.onChooseCharacter).toHaveBeenCalledOnce();
    expect(props.onModeSelect).toHaveBeenCalledOnce();
  });
});
