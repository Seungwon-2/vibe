import { RUNNER_GROUND_Y, RUNNER_PLAYER_X } from './runnerPose';

// Presentation only. Physics, spawn distances and checkpoint coordinates stay
// in the original 960×540 world. A modest zoom retains >90% of forward sight.
export const RUNNER_VIEWPORT = Object.freeze({ width: 960, height: 540, zoom: 1.05 });
export const RUNNER_SPAWN_BUFFER_PIXELS = 120;

export function getRunnerRenderDensity(displayWidth: number, displayHeight: number, pixelRatio: number): number {
  const displayScale = Math.min(displayWidth / RUNNER_VIEWPORT.width, displayHeight / RUNNER_VIEWPORT.height);
  return Math.min(3, Math.max(2, Math.ceil(displayScale * pixelRatio)));
}

export function getRunnerCameraFrame(density = 1) {
  const { width, height, zoom } = RUNNER_VIEWPORT;
  const scrollX = (RUNNER_PLAYER_X - width / 2) * (1 - 1 / zoom);
  const scrollY = (RUNNER_GROUND_Y - height / 2) * (1 - 1 / zoom);
  return {
    zoom: zoom * density,
    // Phaser zooms around the center of its physical viewport.
    scrollX: scrollX - width * (density - 1) / 2,
    scrollY: scrollY - height * (density - 1) / 2,
    left: scrollX + width / 2 * (1 - 1 / zoom),
    top: scrollY + height / 2 * (1 - 1 / zoom),
    visibleWidth: width / zoom,
    visibleHeight: height / zoom,
  };
}
