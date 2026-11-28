import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLAYER_PROFILE } from '../../services/LocalPlayerProfileStore';
import { StageSelect } from './StageSelect';

afterEach(cleanup);

describe('StageSelect reward labels', () => {
  it('retains story course locking without character rewards', () => {
    render(<StageSelect profile={DEFAULT_PLAYER_PROFILE} selectedStageId="dawn-city"
      onSelect={vi.fn()} onStart={vi.fn()} onAchievements={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getAllByText('이전 스테이지 완주 시 해금')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /수정 광산/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /구름 위 하늘길/ })).toBeDisabled();
    expect(document.body.textContent).not.toContain('시즈키 토아');
    expect(document.body.textContent).not.toContain('코가네 랑');
  });
});
