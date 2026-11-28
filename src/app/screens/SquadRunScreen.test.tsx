import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AUDIO_PREFERENCES } from '../../audio/audioPreferences';
import { formatSquadTime } from '../../game/squad/squadFormat';
import type { SquadGameProps } from '../../game/squad/SquadGame';
import type { SquadHudSnapshot, SquadResult, SquadRunSetup } from '../../game/squad/squadTypes';

const gameMock = vi.hoisted(() => ({ props: null as SquadGameProps | null }));
const audioMock = vi.hoisted(() => ({ playEffect: vi.fn() }));
const musicMock = vi.hoisted(() => ({ play: vi.fn(), pause: vi.fn() }));
vi.mock('../../audio/RunnerAudioManager', () => ({ browserRunnerAudio: audioMock }));
vi.mock('../../audio/RunnerMusicManager', () => ({ browserRunnerMusic: musicMock }));
vi.mock('../../game/squad/SquadGame', () => ({
  SquadGame: (props: SquadGameProps) => {
    gameMock.props = props;
    return <div data-testid="squad-game" data-paused={String(props.paused)} />;
  },
}));

import { SquadRunScreen } from './SquadRunScreen';

const RUNNING_HUD: SquadHudSnapshot = {
  phase: 'running', units: 23, elapsedMs: 65_000, stageNumber: 10, section: 2,
  upgrades: { fireRate: 1, damage: 0, multishot: 2 },
  boss: { kind: 'final', hp: 1200, maxHp: 2500 },
  skills: [],
};
const SETUP: SquadRunSetup = {
  heroes: [
    { characterId: 'player-default', level: 1 }, { characterId: 'hanayo-hiyori', level: 1 }, { characterId: 'tokino-mary', level: 1 },
  ],
  stageNumber: 10,
};
const RESULT: SquadResult = {
  heroes: ['player-default', 'hanayo-hiyori', 'tokino-mary'], stageNumber: 10, outcome: 'victory', remainingUnits: 30, elapsedMs: 179_800,
  sectionReached: 3, bossesDefeated: 3, enemiesDefeated: 250, finishedAtIso: '2026-11-27T00:00:00.000Z',
};

function mockMedia({ coarse, landscape }: { coarse: boolean; landscape: boolean }): void {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes('coarse') ? coarse : query.includes('landscape') ? landscape : false,
    media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function renderScreen(overrides: Partial<Parameters<typeof SquadRunScreen>[0]> = {}) {
  const props = {
    setup: SETUP, onFinish: vi.fn(), onExit: vi.fn(),
    audioPreferences: DEFAULT_AUDIO_PREFERENCES, onAudioPreferencesChange: vi.fn(), onUnlockAudio: vi.fn(),
    ...overrides,
  };
  render(<SquadRunScreen {...props} />);
  return props;
}

const gamePaused = () => screen.getByTestId('squad-game').getAttribute('data-paused');

beforeEach(() => {
  mockMedia({ coarse: false, landscape: false });
  gameMock.props = null;
  audioMock.playEffect.mockClear();
  musicMock.play.mockClear();
  musicMock.pause.mockClear();
});
afterEach(cleanup);

describe('SquadRunScreen', () => {
  it('shows the countdown until the game reports zero', () => {
    renderScreen();
    expect(screen.getByRole('status', { name: '3초 후 시작' })).toBeInTheDocument();
    act(() => gameMock.props!.onCountdown(0));
    expect(screen.queryByRole('status', { name: /초 후 시작/ })).not.toBeInTheDocument();
  });

  it('renders HUD values and plays the section music', () => {
    renderScreen();
    act(() => gameMock.props!.onHud(RUNNING_HUD));
    expect(screen.getByText('23')).toBeInTheDocument();
    expect(screen.getByText('2구간 · 달빛 숲길')).toBeInTheDocument();
    expect(screen.getByText('최종 보스')).toBeInTheDocument();
    expect(screen.getByText('1200')).toBeInTheDocument();
    expect(screen.getByLabelText('경과 시간')).toHaveTextContent('1:05');
    expect(musicMock.play).toHaveBeenLastCalledWith('moonlit-forest');
  });

  it('pauses from the HUD button and resumes from the overlay', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
    expect(screen.getByRole('dialog', { name: '일시 정지' })).toBeInTheDocument();
    expect(gamePaused()).toBe('true');
    expect(musicMock.pause).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '계속하기' }));
    expect(gamePaused()).toBe('false');
  });

  it('toggles pause with P and pauses with Escape', () => {
    renderScreen();
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP' });
    expect(gamePaused()).toBe('true');
    fireEvent.keyDown(window, { key: 'p', code: 'KeyP' });
    expect(gamePaused()).toBe('false');
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(gamePaused()).toBe('true');
  });

  it('pauses with the overlay when the tab is hidden', () => {
    renderScreen();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    visibility.mockRestore();
    expect(screen.getByRole('dialog', { name: '일시 정지' })).toBeInTheDocument();
    expect(gamePaused()).toBe('true');
  });

  it('asks a sideways touch device to rotate and keeps the game paused', () => {
    mockMedia({ coarse: true, landscape: true });
    renderScreen();
    expect(screen.getByRole('dialog', { name: '화면을 세로로 돌려 주세요' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '계속하기' })).toBeDisabled();
    expect(gamePaused()).toBe('true');
  });

  it('keeps playing in a landscape desktop window', () => {
    mockMedia({ coarse: false, landscape: true });
    renderScreen();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(gamePaused()).toBe('false');
  });

  it('plays the gate sound and throttles rapid hit sounds', () => {
    renderScreen();
    act(() => {
      gameMock.props!.onEvent({ type: 'gate-passed', gateId: 'gate-60', side: 'left', unitsBefore: 5, unitsAfter: 10 });
      gameMock.props!.onEvent({ type: 'units-lost', count: 1, cause: 'enemy', guarded: false });
      gameMock.props!.onEvent({ type: 'units-lost', count: 1, cause: 'enemy', guarded: false });
    });
    expect(audioMock.playEffect).toHaveBeenCalledWith('gate');
    expect(audioMock.playEffect.mock.calls.filter(([id]) => id === 'hit')).toHaveLength(1);
  });

  it('confirms before leaving the run', () => {
    const props = renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
    fireEvent.click(screen.getByRole('button', { name: '나가기' }));
    expect(screen.getByRole('alertdialog', { name: '이번 판을 종료할까요?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '종료하고 메뉴로' }));
    expect(props.onExit).toHaveBeenCalledTimes(1);
  });

  it('forwards the finished result', () => {
    const props = renderScreen();
    act(() => gameMock.props!.onFinished(RESULT));
    expect(props.onFinish).toHaveBeenCalledTimes(1);
    expect(props.onFinish).toHaveBeenCalledWith(RESULT);
  });

  it('formats elapsed time as m:ss', () => {
    expect(formatSquadTime(179_800)).toBe('2:59');
    expect(formatSquadTime(5_000)).toBe('0:05');
    expect(formatSquadTime(0)).toBe('0:00');
  });
});
