import { describe, expect, it } from 'vitest';
import { CHARACTERS, getCharacter } from '../characters/characterCatalog';
import { getDoubleJumpAnimationFrames, getRunnerAnimationPlayback } from './runnerAnimationConfig';

describe('runner animation playback settings', () => {
  it('uses each character\'s authored terminal FPS and keeps the final pose', () => {
    for (const character of CHARACTERS) {
      expect(getRunnerAnimationPlayback('victory', character)).toEqual({
        frameRate: character.qualityAnimationFps.victory, repeat: 0,
      });
      expect(getRunnerAnimationPlayback('gameOver', character)).toEqual({
        frameRate: character.qualityAnimationFps.gameOver, repeat: 0,
      });
    }
  });

  it('keeps Rang on the fifth double-jump pose through the end of ascent and descent', () => {
    const rang = getCharacter('cogane-rang');
    const frames = rang.qualityAnimations.doubleJump;

    expect(getDoubleJumpAnimationFrames(rang)).toEqual({
      rise: [...frames.slice(0, 5), frames[4]],
      fall: [frames[4], frames[4]],
    });
  });

  it('leaves gameplay animation timing unchanged', () => {
    const character = CHARACTERS[0];
    expect(getRunnerAnimationPlayback('run', character)).toEqual({ frameRate: 20, repeat: -1 });
    expect(getRunnerAnimationPlayback('jump-fall', character)).toEqual({ frameRate: 6, repeat: -1 });
    expect(getRunnerAnimationPlayback('slide', character)).toEqual({ frameRate: 18, repeat: 0 });
    expect(getRunnerAnimationPlayback('slide-enter', character)).toEqual({ frameRate: 18, repeat: 0 });
    expect(getRunnerAnimationPlayback('slide-exit', character)).toEqual({ frameRate: 18, repeat: 0 });
  });
});
