import { describe, expect, it } from 'vitest';
import { SQUAD_DRAG_GAIN, SquadInputBridge } from './SquadInput';

describe('SquadInputBridge', () => {
  it('combines held arrow keys into an axis', () => {
    const bridge = new SquadInputBridge();
    bridge.setAxisKey('left', true);
    expect(bridge.read()).toEqual({ axis: -1, targetX: null });
    bridge.setAxisKey('right', true);
    expect(bridge.read().axis).toBe(0);
  });

  it('turns a relative drag into a target x on the squad plane', () => {
    const bridge = new SquadInputBridge();
    bridge.beginDrag(100, 1);
    bridge.moveDrag(100 + 58.9);
    expect(bridge.read().targetX).toBeCloseTo(1 + SQUAD_DRAG_GAIN, 5);
    bridge.endDrag();
    expect(bridge.read().targetX).toBeNull();
  });

  it('releases keys and drag on clear', () => {
    const bridge = new SquadInputBridge();
    bridge.setAxisKey('right', true);
    bridge.beginDrag(10, 0);
    bridge.clear();
    expect(bridge.read()).toEqual({ axis: 0, targetX: null });
  });
});
