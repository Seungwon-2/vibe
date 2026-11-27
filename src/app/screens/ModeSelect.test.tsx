import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModeSelect } from './ModeSelect';

afterEach(cleanup);

describe('ModeSelect', () => {
  it('offers endless, story and Clone March modes', () => {
    const onSelect = vi.fn();
    render(<ModeSelect onSelect={onSelect} onBack={vi.fn()} />);
    expect(document.querySelectorAll('.mode-option')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /분신 대행진/ }));
    fireEvent.click(screen.getByRole('button', { name: /끝없는 달리기/ }));
    fireEvent.click(screen.getByRole('button', { name: /스토리 스테이지/ }));
    expect(onSelect.mock.calls.map(([mode]) => mode)).toEqual(['squad', 'endless', 'story']);
  });
});
