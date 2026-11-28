import Phaser from 'phaser';
import type { SquadInputBridge } from './SquadInput';
import { SQUAD_VIEWPORT } from './squadProjection';
import { SquadScene, type SquadSceneCallbacks } from './SquadScene';
import type { SquadRunSetup } from './squadTypes';

export function createSquadGameConfig(
  parent: HTMLElement,
  setup: SquadRunSetup,
  inputBridge: SquadInputBridge,
  callbacks: SquadSceneCallbacks,
  paused: boolean,
): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: SQUAD_VIEWPORT.width,
    height: SQUAD_VIEWPORT.height,
    backgroundColor: '#1b2340',
    antialias: true,
    pixelArt: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [SquadScene],
    callbacks: {
      preBoot: (game) => {
        game.registry.set('squadSetup', setup);
        game.registry.set('squadInputBridge', inputBridge);
        game.registry.set('squadCallbacks', callbacks);
        game.registry.set('paused', paused);
      },
    },
  };
}
