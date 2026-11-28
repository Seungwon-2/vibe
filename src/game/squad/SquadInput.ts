import { pixelsPerMeterAtSquad } from './squadProjection';
import type { SquadHeroSlot, SquadInput } from './squadTypes';

/** Relative drag gain: a finger moving 1 m worth of screen moves the squad 1.2 m, so it never covers the squad. */
export const SQUAD_DRAG_GAIN = 1.2;

/** Collects keyboard and pointer steering between Phaser input events and the simulation. */
export class SquadInputBridge {
  private left = false;
  private right = false;
  private drag: { startScreenX: number; startSquadX: number; screenX: number } | null = null;
  private readonly castRequests = new Set<SquadHeroSlot>();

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

  /** Queues a skill card tap; the next read() hands it to the simulation once. */
  requestCast(slot: SquadHeroSlot): void {
    this.castRequests.add(slot);
  }

  read(): SquadInput {
    const axis = ((this.right ? 1 : 0) - (this.left ? 1 : 0)) as -1 | 0 | 1;
    const targetX = this.drag
      ? this.drag.startSquadX + (this.drag.screenX - this.drag.startScreenX) / pixelsPerMeterAtSquad() * SQUAD_DRAG_GAIN
      : null;
    if (this.castRequests.size === 0) return { axis, targetX };
    const castSlots = [...this.castRequests];
    this.castRequests.clear();
    return { axis, targetX, castSlots };
  }

  clear(): void {
    this.left = false;
    this.right = false;
    this.drag = null;
    this.castRequests.clear();
  }
}
