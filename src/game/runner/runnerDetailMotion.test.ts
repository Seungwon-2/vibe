import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { getCharacter } from '../characters/characterCatalog';
import { RangSlideMotion, RunnerDetailMotion } from './runnerDetailMotion';

describe('runner detail art', () => {
  it('plays the countdown blink and start poses at the existing sprite pivot', () => {
    const character = getCharacter('player-default');
    const art = {
      texture: { key: '' },
      setTexture(key: string) { this.texture.key = key; },
      setOrigin: vi.fn().mockReturnThis(),
      setDepth: vi.fn().mockReturnThis(),
      setVisible: vi.fn().mockReturnThis(),
      setPosition: vi.fn().mockReturnThis(),
      setDisplaySize: vi.fn().mockReturnThis(),
      setAlpha: vi.fn().mockReturnThis(),
      setFlipX: vi.fn().mockReturnThis(),
    };
    const scene = { add: { image: () => art } };
    const sprite = {
      scene: { textures: { exists: vi.fn(() => true) } },
      texture: { key: character.qualityAnimations.run[0].textureKey },
      anims: { currentAnim: { key: 'player-default:run' }, restart: vi.fn() },
      x: 170, y: 476, scaleY: 0.5, displayWidth: 96, displayHeight: 96, alpha: 0.4,
      setVisible: vi.fn(),
    };
    const motion = new RunnerDetailMotion(scene as unknown as Phaser.Scene,
      sprite as unknown as Phaser.Physics.Arcade.Sprite, character, false, () => false);
    for (const [elapsed, frame] of [[0, 1], [2720, 2], [2810, 3], [2890, 2], [2960, 1]]) {
      motion.update(16, elapsed);
      expect(art.texture.key).toBe(`player-default:detail:idle-0${frame}`);
    }
    expect(art.setPosition).toHaveBeenLastCalledWith(170, 470);
    expect(art.setDisplaySize).toHaveBeenLastCalledWith(96, 96);
    expect(art.setAlpha).toHaveBeenLastCalledWith(0.4);
    motion.update(16, null);
    expect(art.texture.key).toBe('player-default:detail:start-01');
    motion.update(75, null);
    expect(art.texture.key).toBe('player-default:detail:start-02');
    motion.update(75, null);
    expect(art.texture.key).toBe('player-default:detail:run-01');
    expect(sprite.anims.restart).toHaveBeenCalledOnce();
    sprite.scene.textures.exists.mockReturnValue(false);
    motion.update(16, null);
    expect(art.setVisible).toHaveBeenLastCalledWith(false);
    expect(sprite.setVisible).toHaveBeenLastCalledWith(true);
  });
});

describe('Rang slide visuals', () => {
  it('holds the last slide pose under an overhead hazard and then recovers in order', () => {
    const slide = new RangSlideMotion();
    const clear = () => false;
    const blocked = () => true;
    expect(slide.update('slide', 16, clear)).toBe(1);
    expect(slide.update('slide', 240, clear)).toBe(4);
    expect(slide.update('run', 16, blocked)).toBe(4);
    expect(slide.update('run', 180, blocked)).toBe(4);
    expect(slide.update('run', 16, clear)).toBe('low-recovery');
    expect(slide.update('run', 28, clear)).toBe(5);
    expect(slide.update('run', 28, clear)).toBe(6);
    expect(slide.update('run', 56, clear)).toBeUndefined();
  });

  it('restores the low pose and cancels recovery when jumping, taking a hit, or sliding again', () => {
    const slide = new RangSlideMotion(true);
    const clear = () => false;
    expect(slide.update('slide', 16, clear)).toBe(4);
    expect(slide.update('run', 16, clear)).toBe('low-recovery');
    expect(slide.update('slide', 16, clear)).toBe(1);
    expect(slide.update('jump', 16, clear)).toBeUndefined();
    expect(slide.update('run', 16, clear)).toBeUndefined();
    expect(slide.update('slide', 16, clear)).toBe(1);
    expect(slide.update('hurt', 16, clear)).toBeUndefined();
    expect(slide.update('run', 16, clear)).toBeUndefined();
  });
});
