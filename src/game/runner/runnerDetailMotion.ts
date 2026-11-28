import type Phaser from 'phaser';
import { getCharacterDetailAnimations } from '../characters/characterDetailMotion';
import type { CharacterAnimationName, CharacterDefinition, CharacterFrameRef } from '../characters/characterTypes';

const SLIDE_FRAME_MS = 1000 / 18;
const START_FRAME_MS = 75;
const rangRecoveryFrameMs = [SLIDE_FRAME_MS / 2, SLIDE_FRAME_MS / 2, SLIDE_FRAME_MS] as const;

export class RangSlideMotion {
  private phase: 'entry' | 'waiting' | 'recovery' | null;
  private elapsedMs: number;

  constructor(restoredSlide = false) {
    this.phase = restoredSlide ? 'entry' : null;
    this.elapsedMs = restoredSlide ? 4 * SLIDE_FRAME_MS : 0;
  }

  update(action: string, deltaMs: number, underOverhead: () => boolean): number | 'low-recovery' | undefined {
    if (action === 'slide') {
      this.elapsedMs = this.phase === 'entry' ? this.elapsedMs + deltaMs : 0;
      this.phase = 'entry';
      return Math.min(4, 1 + Math.floor(this.elapsedMs / SLIDE_FRAME_MS));
    }
    if (action === 'run' && this.phase !== null) {
      if (this.phase !== 'recovery' && underOverhead()) {
        this.phase = 'waiting';
        return 4;
      }
      this.elapsedMs = this.phase === 'recovery' ? this.elapsedMs + deltaMs : 0;
      this.phase = 'recovery';
      if (this.elapsedMs < rangRecoveryFrameMs[0]) return 'low-recovery';
      if (this.elapsedMs < rangRecoveryFrameMs[0] + rangRecoveryFrameMs[1]) return 5;
      if (this.elapsedMs < rangRecoveryFrameMs[0] + rangRecoveryFrameMs[1] + rangRecoveryFrameMs[2]) return 6;
    }
    this.phase = null;
    this.elapsedMs = 0;
    return undefined;
  }
}

/** Draws the handoff art at the existing Arcade sprite's visual pivot. */
export class RunnerDetailMotion {
  private readonly art: Phaser.GameObjects.Image;
  private readonly clips;
  private readonly rangSlide?: RangSlideMotion;
  private countdownActive = false;
  private startElapsedMs: number | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly sprite: Phaser.Physics.Arcade.Sprite,
    private readonly character: CharacterDefinition,
    restoredSlide: boolean,
    private readonly underOverhead: () => boolean,
  ) {
    this.clips = getCharacterDetailAnimations(character.id);
    this.art = scene.add.image(sprite.x, sprite.y, sprite.texture.key)
      .setOrigin(0.5, 90 / 96).setDepth(sprite.depth).setVisible(false);
    if (character.id === 'cogane-rang') this.rangSlide = new RangSlideMotion(restoredSlide);
  }

  update(deltaMs: number, countdownElapsedMs: number | null): void {
    const { sprite, character, clips, art } = this;
    const action = sprite.anims.currentAnim?.key.split(':').at(-1) ?? '';
    const openingFrame = this.getOpeningFrame(action, deltaMs, countdownElapsedMs);
    const rangFrame = this.rangSlide?.update(action, deltaMs, this.underOverhead);
    const [id, kind, clip, index] = sprite.texture.key.split(':');
    const animationFrame = id === character.id && kind === 'quality'
      ? clips[clip as CharacterAnimationName]?.[
        action === 'double-jump-fall' && (character.id === 'hanayo-hiyori' || character.id === 'tokino-mary')
          ? 5 : Number(index) - 1
      ] : undefined;
    const slideFrame = rangFrame === 'low-recovery' ? clips.slideRecovery?.[0]
      : rangFrame === undefined ? undefined : clips.slide?.[rangFrame - 1];
    const frame = openingFrame ?? slideFrame ?? animationFrame;
    const hasDetail = frame !== undefined && sprite.scene.textures.exists(frame.textureKey);
    sprite.setVisible(!hasDetail);
    art.setVisible(hasDetail);
    if (!hasDetail) return;

    if (art.texture.key !== frame.textureKey) art.setTexture(frame.textureKey);
    const pivotY = sprite.y - (character.qualityFrameSize - character.qualityPivotY) * sprite.scaleY;
    art.setPosition(sprite.x, pivotY)
      .setDisplaySize(sprite.displayWidth, sprite.displayHeight)
      .setAlpha(sprite.alpha)
      .setFlipX(sprite.flipX);
    if (sprite.isTinted) {
      art.setTint(sprite.tintTopLeft, sprite.tintTopRight, sprite.tintBottomLeft, sprite.tintBottomRight);
      art.tintFill = sprite.tintFill;
    } else if (art.isTinted) {
      art.clearTint();
    }
  }

  destroy(): void {
    this.art.destroy();
  }

  private getOpeningFrame(action: string, deltaMs: number, countdownElapsedMs: number | null): CharacterFrameRef | undefined {
    const { idle, start } = this.clips;
    if (!idle) return undefined;
    if (countdownElapsedMs !== null) {
      this.countdownActive = true;
      if (start) {
        if (countdownElapsedMs < 2700 || countdownElapsedMs >= 2940) return idle[0];
        return idle[countdownElapsedMs >= 2770 && countdownElapsedMs < 2870 ? 2 : 1];
      }
      const elapsed = Math.max(0, countdownElapsedMs - 2000);
      const index = Math.floor(elapsed * 6 / 1000);
      return idle[Math.min(index, idle.length - 1)];
    }
    if (this.countdownActive) {
      this.countdownActive = false;
      if (start && action === 'run') this.startElapsedMs = 0;
      else if (action === 'run') this.sprite.anims.restart();
    } else if (this.startElapsedMs !== null) {
      this.startElapsedMs += deltaMs;
    }
    if (action !== 'run' || this.startElapsedMs === null || !start) {
      this.startElapsedMs = null;
      return undefined;
    }
    const frame = start[Math.floor(this.startElapsedMs / START_FRAME_MS)];
    if (!frame) {
      this.startElapsedMs = null;
      this.sprite.anims.restart();
    }
    return frame;
  }
}
