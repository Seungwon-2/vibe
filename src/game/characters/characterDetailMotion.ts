import type { CharacterAnimationName, CharacterFrameRef, CharacterId } from './characterTypes';

type DetailClip = CharacterAnimationName | 'slideRecovery';
type ClipDefinition = readonly [clip: DetailClip, stem: string, count: number, extension: 'png' | 'webp'];

const actionClips: readonly ClipDefinition[] = [
  ['jump', 'jump', 6, 'png'],
  ['doubleJump', 'double-jump', 6, 'png'],
  ['hurt', 'hurt', 6, 'png'],
  ['victory', 'victory', 6, 'png'],
  ['gameOver', 'game-over', 6, 'png'],
];

const rinToaClips: readonly ClipDefinition[] = [
  ['idle', 'idle', 3, 'png'],
  ['start', 'start', 2, 'png'],
  ['run', 'run', 12, 'webp'],
  ['slide', 'slide', 6, 'webp'],
  ...actionClips,
];

const hiyoriMaryClips: readonly ClipDefinition[] = [
  ['run', 'run', 12, 'png'],
  ['slide', 'slide', 6, 'png'],
  ...actionClips,
];

const clipsByCharacter: Readonly<Record<CharacterId, readonly ClipDefinition[]>> = {
  'player-default': rinToaClips,
  'goth-student': rinToaClips,
  'hanayo-hiyori': [['idle', 'idle', 1, 'png'], ...hiyoriMaryClips],
  'tokino-mary': [['idle', 'idle', 6, 'png'], ...hiyoriMaryClips],
  'cogane-rang': [
    ['idle', 'idle', 3, 'png'],
    ['start', 'start', 2, 'png'],
    ['run', 'run', 12, 'png'],
    ['jump', 'jump', 6, 'png'],
    ['doubleJump', 'double-jump', 6, 'png'],
    ['hurt', 'hurt', 6, 'png'],
    ['victory', 'victory', 6, 'png'],
    ['gameOver', 'game-over', 6, 'png'],
    ['slide', 'slide', 6, 'png'],
    ['slideRecovery', 'slide-04-05', 1, 'png'],
  ],
};

type DetailAnimations = Readonly<Partial<Record<DetailClip, readonly CharacterFrameRef[]>>>;

export function getCharacterDetailAnimations(id: CharacterId): DetailAnimations {
  return detailAnimations[id];
}

const detailAnimations: Readonly<Record<string, DetailAnimations>> = Object.fromEntries(Object.entries(clipsByCharacter).map(([id, clips]) => [
  id,
  Object.fromEntries(clips.map(([clip, stem, count, extension]) => [
    clip,
    Array.from({ length: count }, (_, index) => {
      const file = clip === 'slideRecovery' ? stem : `${stem}-${String(index + 1).padStart(2, '0')}`;
      return {
        textureKey: `${id}:detail:${file}`,
        url: `/assets/character/game-motion/${id}/detail/${file}.${extension}`,
      };
    }),
  ])),
]));
