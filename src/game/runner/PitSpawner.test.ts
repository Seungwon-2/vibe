import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { createRunnerSnapshot, startRunner } from './RunnerSimulation';
import { PitSpawner, getPitDefinitions, isPitClearance } from './PitSpawner';
import { RUNNER_GROUND_Y, RUNNER_PLAYER_X } from './RunnerPlayer';
import { RUNNER_CONFIG } from './runnerConfig';

function makeScene() {
  const overlaps: (() => void)[] = [];
  const graphicsObjects: ReturnType<typeof makeGraphics>[] = [];
  const zones: ReturnType<typeof makeZone>[] = [];
  const scene = {
    scale: { height: 540 },
    add: {
      rectangle: vi.fn(() => {
        const zone = makeZone();
        zones.push(zone);
        return zone;
      }),
      graphics: vi.fn(() => {
        const graphics = makeGraphics();
        graphicsObjects.push(graphics);
        return graphics;
      }),
      text: vi.fn(),
    },
    physics: { add: {
      existing: vi.fn(),
      overlap: vi.fn((_player: unknown, _zone: unknown, callback: () => void) => overlaps.push(callback)),
    } },
    time: { delayedCall: vi.fn((_delay: number, callback: () => void) => callback()) },
  };
  return { scene: scene as unknown as Phaser.Scene, overlaps, graphicsObjects, zones };
}

function makeZone() {
  const zone = {
    x: 0, y: 0,
    body: { setAllowGravity: vi.fn(), setImmovable: vi.fn() },
    setOrigin: vi.fn(() => zone),
    setPosition: vi.fn((x: number, y: number) => { zone.x = x; zone.y = y; return zone; }),
    destroy: vi.fn(),
  };
  return zone;
}

function makePlayer() {
  return { body: { left: 150, right: 190, top: 344, bottom: 420, velocity: { y: 0 } } };
}

function makeGraphics() {
  const graphics = {
    x: 0, y: 0,
    fillStyle: vi.fn(() => graphics), fillRect: vi.fn(() => graphics), lineStyle: vi.fn(() => graphics),
    fillTriangle: vi.fn(() => graphics), fillEllipse: vi.fn(() => graphics),
    lineBetween: vi.fn(() => graphics), setDepth: vi.fn(() => graphics),
    setPosition: vi.fn((x: number, y: number) => { graphics.x = x; graphics.y = y; return graphics; }),
    destroy: vi.fn(),
  };
  return graphics;
}

describe('pit schedule and clearance', () => {
  it('creates stable first and recurring pits and clips at the requested distance', () => {
    expect(getPitDefinitions(849)).toEqual([]);
    expect(getPitDefinitions(4_350)).toEqual([
      { id: 'pit-850', distanceMeters: 850, widthMeters: 30, tutorialWarning: true },
      { id: 'pit-2600', distanceMeters: 2_600, widthMeters: 30, tutorialWarning: false },
      { id: 'pit-4350', distanceMeters: 4_350, widthMeters: 30, tutorialWarning: false },
    ]);
    expect(new Set(getPitDefinitions(20_000).map((pit) => pit.id)).size)
      .toBe(getPitDefinitions(20_000).length);
  });

  it('keeps late endless pit schedules deterministic and bounded to the requested horizon', () => {
    const pits = getPitDefinitions(100_000);
    expect(pits).toEqual(getPitDefinitions(100_000));
    expect(pits.every((pit) => pit.distanceMeters <= 100_000)).toBe(true);
    expect(new Set(pits.map(({ id }) => id)).size).toBe(pits.length);
    expect(pits.some(({ distanceMeters }) => distanceMeters > 90_000)).toBe(true);
  });

  it('treats the pit width and configured clearance as one exclusion radius', () => {
    const pit = getPitDefinitions(850)[0];
    expect(isPitClearance(850 + 215, pit)).toBe(true);
    expect(isPitClearance(850 + 215.01, pit)).toBe(false);
    expect(isPitClearance(850 + 20, pit, 0)).toBe(false);
  });
});

describe('PitSpawner', () => {
  it('draws biome-aware gaps without creating text labels', () => {
    const mock = makeScene();
    const player = makePlayer();
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite,
      vi.fn(() => 'ignored' as const));
    const running = { ...startRunner(createRunnerSnapshot('player-default')),
      distanceMeters: 600, worldDistance: 1_800 };
    spawner.update(running);
    expect(mock.zones).toHaveLength(1);
    expect(mock.scene.add.rectangle).toHaveBeenCalledWith(0, RUNNER_GROUND_Y - 1,
      RUNNER_CONFIG.pitWidthMeters / RUNNER_CONFIG.metersPerWorldUnit, 4, 0xffffff, 0);
    expect(mock.zones[0].setOrigin).toHaveBeenCalledWith(0.5);
    expect(mock.graphicsObjects[0].setDepth).toHaveBeenCalledWith(-1);
    expect(mock.graphicsObjects[0].fillRect).toHaveBeenNthCalledWith(
      1,
      -RUNNER_CONFIG.pitWidthMeters / RUNNER_CONFIG.metersPerWorldUnit / 2,
      0,
      RUNNER_CONFIG.pitWidthMeters / RUNNER_CONFIG.metersPerWorldUnit,
      70,
    );
    spawner.update({ ...running, distanceMeters: 2_350, worldDistance: 7_050 });
    expect(mock.scene.add.text).not.toHaveBeenCalled();
    expect(mock.zones).toHaveLength(2);
    spawner.destroy();
    expect(mock.zones.every((zone) => zone.destroy.mock.calls.length === 1)).toBe(true);
    expect(mock.graphicsObjects.every((graphics) => graphics.destroy.mock.calls.length === 1)).toBe(true);
  });

  it('spawns wide gaps offscreen at high speed and never respawns an earlier gap', () => {
    const mock = makeScene();
    const spawner = new PitSpawner(mock.scene, makePlayer() as unknown as Phaser.Physics.Arcade.Sprite,
      vi.fn(() => 'ignored' as const));
    const running = startRunner(createRunnerSnapshot('player-default'));
    const wide = getPitDefinitions(12_000).find(({ widthMeters }) => widthMeters === RUNNER_CONFIG.widePitWidthMeters)!;
    const edge = wide.distanceMeters - wide.widthMeters / 2;
    const fastApproach = edge - 550;
    spawner.update({ ...running, speedUnitsPerSecond: 1_200,
      distanceMeters: fastApproach, worldDistance: fastApproach * 3 });
    const wideZone = mock.zones.findIndex(({ x }) => x === 170 + (wide.distanceMeters - fastApproach) * 3);
    expect(wideZone).toBeGreaterThanOrEqual(0);
    expect(mock.zones[wideZone].x - wide.widthMeters / RUNNER_CONFIG.metersPerWorldUnit / 2).toBeGreaterThan(960);
    spawner.update({ ...running, distanceMeters: fastApproach + 10, worldDistance: (fastApproach + 10) * 3 });
    expect(mock.zones[wideZone].x).toBe(170 + (wide.distanceMeters - fastApproach - 10) * 3);
    spawner.update({ ...running, distanceMeters: edge, worldDistance: edge * 3 });
    expect(mock.scene.add.text).not.toHaveBeenCalled();

    spawner.update({ ...running, distanceMeters: 9_260, worldDistance: 27_780 });
    const active = spawner.createCheckpoint().entities;
    expect(active.map(({ id }) => id)).toEqual(['pit-9600']);
    spawner.destroy();
  });

  it('recovers an upcoming wide gap missing from a legacy checkpoint', () => {
    const mock = makeScene();
    const spawner = new PitSpawner(mock.scene, makePlayer() as unknown as Phaser.Physics.Arcade.Sprite,
      vi.fn(() => 'ignored' as const));
    const paused = { ...startRunner(createRunnerSnapshot('player-default')), phase: 'paused' as const,
      distanceMeters: 8_300, worldDistance: 24_900 };
    expect(spawner.restoreCheckpoint({ pitCursor: 8, entities: [] }, paused)).toBe(true);
    spawner.update({ ...paused, phase: 'running' });
    expect(spawner.createCheckpoint().entities.map(({ id }) => id)).toEqual(['wide-pit-8600']);
    spawner.destroy();
  });

  it('resolves a pit fall when the feet cross ground level', () => {
    const mock = makeScene();
    const onPitFall = vi.fn(() => 'fatal' as const);
    const player = makePlayer();
    player.body.left = 100;
    player.body.right = 140;
    player.body.bottom = RUNNER_GROUND_Y;
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite, onPitFall);
    const running = { ...startRunner(createRunnerSnapshot('player-default')),
      distanceMeters: 600, worldDistance: 1_800 };
    spawner.update(running);
    spawner.update({ ...running, distanceMeters: 850, worldDistance: 2_550 });
    expect(onPitFall).not.toHaveBeenCalled();
    player.body.left = 105;
    player.body.right = 145;
    player.body.bottom = RUNNER_GROUND_Y - 1;
    player.body.velocity.y = 200;
    spawner.update({ ...running, distanceMeters: 850, worldDistance: 2_550 });
    expect(onPitFall).toHaveBeenCalledTimes(1);
    expect(onPitFall).toHaveBeenCalledWith(expect.objectContaining({ id: 'pit-850' }));
    expect(mock.zones[0].destroy).toHaveBeenCalledOnce();
    expect(mock.graphicsObjects[0].destroy).not.toHaveBeenCalled();
    const artPositionCalls = mock.graphicsObjects[0].setPosition.mock.calls.length;

    spawner.update({ ...running, distanceMeters: 900, worldDistance: 2_700 });
    expect(mock.graphicsObjects[0].setPosition).toHaveBeenCalledTimes(artPositionCalls);
    expect(mock.graphicsObjects[0].destroy).not.toHaveBeenCalled();

    spawner.destroy();
    expect(mock.graphicsObjects[0].destroy).toHaveBeenCalledOnce();
    expect(mock.zones[0].destroy).toHaveBeenCalledOnce();
  });

  it('starts the floor gap at the foot center and resolves only at ground level', () => {
    const mock = makeScene();
    const player = makePlayer();
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite,
      vi.fn(() => 'fatal' as const));
    const running = { ...startRunner(createRunnerSnapshot('player-default')),
      distanceMeters: 600, worldDistance: 1_800 };
    spawner.update(running);
    spawner.update({ ...running, distanceMeters: 850, worldDistance: 2_550 });
    expect(spawner.isPlayerFootInPitOpening(170)).toBe(true);
    expect(spawner.isPlayerFootInPitOpening(124)).toBe(false);
    expect(spawner.isPlayerFootInPitOpening(216)).toBe(false);
    expect(player.body.bottom).toBeLessThan(RUNNER_GROUND_Y);
    spawner.destroy();
  });

  it('resolves a floor gap crossed between high-speed updates while grounded', () => {
    const mock = makeScene();
    const player = makePlayer();
    player.body.left = 150;
    player.body.right = 190;
    player.body.bottom = RUNNER_GROUND_Y;
    const onPitFall = vi.fn(() => 'fatal' as const);
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite,
      onPitFall);
    const running = { ...startRunner(createRunnerSnapshot('player-default')),
      distanceMeters: 600, worldDistance: 1_800 };

    spawner.update(running);
    spawner.update({ ...running, distanceMeters: 1_000, worldDistance: 3_000 });

    expect(onPitFall).toHaveBeenCalledOnce();
    expect(onPitFall).toHaveBeenCalledWith(expect.objectContaining({ id: 'pit-850' }));
    expect(mock.graphicsObjects[0].destroy).not.toHaveBeenCalled();
    spawner.destroy();
  });

  it('keeps the 13,100m opening beneath the falling runner after a delayed grounded frame', () => {
    const mock = makeScene();
    const player = makePlayer();
    player.body.bottom = RUNNER_GROUND_Y;
    const onPitFall = vi.fn(() => 'fatal' as const);
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite, onPitFall);
    const running = startRunner(createRunnerSnapshot('player-default'));
    spawner.update({ ...running, distanceMeters: 13_084.9 });
    expect(mock.graphicsObjects).toHaveLength(1);

    spawner.update({ ...running, distanceMeters: 13_118.9 });

    expect(onPitFall).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'pit-13100' }));
    const art = mock.graphicsObjects[0];
    const [fallX, fallY] = art.setPosition.mock.lastCall!;
    const halfWidth = RUNNER_CONFIG.pitWidthMeters / RUNNER_CONFIG.metersPerWorldUnit / 2;
    expect(Math.abs(fallX - RUNNER_PLAYER_X)).toBeLessThan(halfWidth);
    expect(fallY).toBe(RUNNER_GROUND_Y);
    spawner.update({ ...running, distanceMeters: 13_120 });
    expect(art.setPosition).toHaveBeenLastCalledWith(fallX, fallY);
    expect(art.destroy).not.toHaveBeenCalled();
    spawner.destroy();
  });

  it('lets the runner land after leaving the far edge in the same frame', () => {
    const mock = makeScene();
    const player = makePlayer();
    const onPitFall = vi.fn(() => 'fatal' as const);
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite, onPitFall);
    const running = startRunner(createRunnerSnapshot('player-default'));
    player.body.bottom = RUNNER_GROUND_Y - 5;
    player.body.velocity.y = 300;
    spawner.update({ ...running, distanceMeters: 13_114 });

    player.body.bottom = RUNNER_GROUND_Y;
    spawner.update({ ...running, distanceMeters: 13_117 });

    expect(onPitFall).not.toHaveBeenCalled();
    expect(spawner.isPlayerFootInPitOpening(RUNNER_PLAYER_X)).toBe(false);
    spawner.destroy();
  });

  it('removes pit art after a guarded contact instead of retaining it for a fatal fall', () => {
    const mock = makeScene();
    const onPitFall = vi.fn(() => 'rescued' as const);
    const player = makePlayer();
    player.body.bottom = RUNNER_GROUND_Y;
    player.body.velocity.y = 12;
    const spawner = new PitSpawner(mock.scene, player as unknown as Phaser.Physics.Arcade.Sprite, onPitFall);
    const running = { ...startRunner(createRunnerSnapshot('hanayo-hiyori')),
      distanceMeters: 600, worldDistance: 1_800 };
    spawner.update(running);
    spawner.update({ ...running, distanceMeters: 850, worldDistance: 2_550 });

    expect(onPitFall).toHaveBeenCalledOnce();
    expect(mock.zones[0].destroy).toHaveBeenCalledOnce();
    expect(mock.graphicsObjects[0].destroy).toHaveBeenCalledOnce();
  });
});
