import Phaser from 'phaser';
import type { CharacterId } from '../characters/characterTypes';
import type { RunnerFinishOutcome, RunnerMode, RunnerResult, RunnerSnapshot, RunnerVisualMode, StoryStageId } from './runnerTypes';
import type { RunnerInputBridge } from './RunnerInput';
import { RunnerScene } from './RunnerScene';
import { RUNNER_CONFIG } from './runnerConfig';
import type { RunnerEvent } from './runnerEvents';
import type { RunnerActiveSession } from './runnerSessionTypes';
import { getRunnerRenderDensity, RUNNER_VIEWPORT } from './runnerViewport';

export type RunnerGameCallbacks = {
  onSnapshot(snapshot: RunnerSnapshot): void;
  onFinished(result: RunnerResult, outcome: RunnerFinishOutcome): void;
  onEvent?(event: RunnerEvent): void;
  onCheckpoint?(session: RunnerActiveSession): void;
  onTerminalCheckpoint?(result: RunnerResult, outcome: RunnerFinishOutcome): void;
  onError(error: Error): void;
};

export function createRunnerGameConfig(
  parent: HTMLElement,
  characterId: CharacterId,
  mode: RunnerMode,
  storyStageId: StoryStageId | null,
  trailCosmeticId: string | null,
  inputBridge: RunnerInputBridge,
  callbacks: RunnerGameCallbacks,
  tutorialEnabled: boolean,
  initialSession: RunnerActiveSession | null = null,
  visualMode: RunnerVisualMode = 'calm',
): Phaser.Types.Core.GameConfig {
  const pixelRatio = parent.ownerDocument.defaultView?.devicePixelRatio ?? 1;
  const density = getRunnerRenderDensity(parent.clientWidth, parent.clientHeight, pixelRatio);
  return {
    type: Phaser.AUTO,
    parent,
    width: RUNNER_VIEWPORT.width * density,
    height: RUNNER_VIEWPORT.height * density,
    backgroundColor: '#10152d',
    pixelArt: false,
    antialias: true,
    roundPixels: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: {
      default: 'arcade',
      arcade: {
        width: RUNNER_VIEWPORT.width,
        height: RUNNER_VIEWPORT.height,
        gravity: { x: 0, y: RUNNER_CONFIG.gravityY },
        debug: false,
      },
    },
    scene: [RunnerScene],
    callbacks: {
      preBoot: (game) => {
        game.registry.set('characterId', characterId);
        game.registry.set('runnerMode', mode);
        game.registry.set('storyStageId', storyStageId);
        game.registry.set('trailCosmeticId', trailCosmeticId);
        game.registry.set('inputBridge', inputBridge);
        game.registry.set('onSnapshot', callbacks.onSnapshot);
        game.registry.set('onFinished', callbacks.onFinished);
        game.registry.set('onEvent', callbacks.onEvent);
        game.registry.set('onCheckpoint', callbacks.onCheckpoint);
        game.registry.set('onTerminalCheckpoint', callbacks.onTerminalCheckpoint);
        game.registry.set('onError', callbacks.onError);
        game.registry.set('runnerTutorialEnabled', tutorialEnabled);
        game.registry.set('initialRunnerSession', initialSession);
        game.registry.set('runnerVisualMode', visualMode);
      },
    },
  };
}
