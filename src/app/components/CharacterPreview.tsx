import { useEffect, useState, type CSSProperties } from 'react';
import { getCharacterDetailAnimations } from '../../game/characters/characterDetailMotion';
import type { CharacterAnimationName, CharacterDefinition } from '../../game/characters/characterTypes';

export type CharacterPreviewProps = {
  character: CharacterDefinition;
  selected: boolean;
  animation?: CharacterAnimationName;
  loop?: boolean;
  playbackRate?: number;
  variant?: 'showcase' | 'roster' | 'runway';
};

type SpriteStyle = CSSProperties & { '--preview-scale': string };

const PREVIEW_CONTENT_HEIGHT = 136;
const PREVIEW_BASELINE = 91;
const PREVIEW_FRAME_SIZE = 96;

const CONTENT_HEIGHT: Readonly<Record<CharacterDefinition['id'], number>> = {
  'player-default': 70.5,
  'goth-student': 70.5,
  'cogane-rang': 72.75,
  'hanayo-hiyori': 69,
  'tokino-mary': 72.75,
};

export function CharacterPreview({ character, selected, animation, loop = true, playbackRate = 1, variant }: CharacterPreviewProps): React.JSX.Element {
  const animationName = animation ?? (variant === 'showcase' ? 'run'
    : variant === 'roster' ? 'idle'
      : selected ? 'run' : character.id === 'player-default' ? 'victory' : 'idle');
  const detail = getCharacterDetailAnimations(character.id);
  const frames = detail[animationName] ?? character.qualityAnimations[animationName];
  const animationKey = `${character.id}:${animationName}`;
  const [playhead, setPlayhead] = useState({ animationKey, frameIndex: 0 });
  const frameIndex = playhead.animationKey === animationKey ? playhead.frameIndex : 0;
  const frame = frames[Math.min(frameIndex, frames.length - 1)];
  const previewScaleStyle: SpriteStyle = {
    '--preview-scale': `${PREVIEW_CONTENT_HEIGHT / CONTENT_HEIGHT[character.id]}`,
  };

  useEffect(() => {
    const preloadedFrames = frames.map(({ url }) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      return image;
    });
    return () => {
      for (const image of preloadedFrames) image.onload = null;
    };
  }, [frames]);

  useEffect(() => {
    if (frames.length < 2 || (!loop && frameIndex >= frames.length - 1)) return;
    const safePlaybackRate = Number.isFinite(playbackRate) ? Math.max(0.1, playbackRate) : 1;
    const timeout = window.setTimeout(() => {
      setPlayhead({ animationKey, frameIndex: (frameIndex + 1) % frames.length });
    }, 1000 / (character.qualityAnimationFps[animationName] * safePlaybackRate));
    return () => window.clearTimeout(timeout);
  }, [animationKey, animationName, character.qualityAnimationFps, frameIndex, frames.length, loop, playbackRate]);

  const variantClass = variant ? ` character-preview--${variant}` : '';
  return (
    <span className={`character-preview${variantClass}`} aria-hidden="true">
      <span className="character-preview__sprite" data-testid={`character-preview-frame-${character.id}${variant ? `-${variant}` : ''}`} style={previewScaleStyle}>
        <img
          className="character-preview__sheet"
          data-testid={`character-preview-${character.id}${variant ? `-${variant}` : ''}`}
          data-animation={animationName}
          data-frame={frame.textureKey}
          src={frame.url}
          alt=""
          draggable={false}
          style={{
            top: `${(PREVIEW_BASELINE - character.qualityPivotY * character.qualityScale) / PREVIEW_FRAME_SIZE * 100}%`,
          }}
        />
      </span>
    </span>
  );
}
