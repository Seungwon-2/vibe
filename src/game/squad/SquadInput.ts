import { pixelsPerMeterAtSquad } from './squadProjection';
import type { SquadInput } from './squadTypes';

/** Relative drag gain: a finger moving 1 m worth of screen moves the squad 1.2 m, so it never covers the squad. */
export const SQUAD_DRAG_GAIN = 1.2;

/** Collects keyboard and pointer steering between Phaser input events and the simulation. */
export class SquadInputBridge {
  private left = false;
  private right = false;
  private drag: { startScreenX: number; startSquadX: number; screenX: number } | null = null;

  setAxisKey(side: 'left' | 'right', down: boolean): void {
    if (side === 'left') this.left = down;
    else this.right = down;
  }

  beginDrag(screenX: number, squadX: number): void {
    this.drag = { startScreenX: screenX, startSquadX: squadX, screenX };
  }

  moveDrag(screenX: number): void {
    if (this.drag) this.drag.screenX = screenX;
  }

  endDrag(): void {
    this.drag = null;
  }

  read(): SquadInput {
    const axis = ((this.right ? 1 : 0) - (this.left ? 1 : 0)) as -1 | 0 | 1;
    const targetX = this.drag
      ? this.drag.startSquadX + (this.drag.screenX - this.drag.startScreenX) / pixelsPerMeterAtSquad() * SQUAD_DRAG_GAIN
      : null;
    return { axis, targetX };
  }

  clear(): void {
    this.left = false;
    this.right = false;
    this.drag = null;
  }
}
