import Phaser from 'phaser';
import { CHARACTERS } from '../characters/characterCatalog';
import type { CharacterId } from '../characters/characterTypes';
import { getBiomeById } from '../visuals/runnerBiomes';
import {
  SQUAD_PROJECTILE_STYLES, SQUAD_SECTION_STYLES, getSquadBackFrames, getSquadShadowTexture, type SquadSectionStyle,
} from './squadAssets';
import { SQUAD_CONFIG } from './squadConfig';
import { getSquadSection } from './squadCourse';
import { getFormationOffsets } from './squadFormation';
import type { SquadInputBridge } from './SquadInput';
import { SQUAD_CAMERA, SQUAD_VIEWPORT, projectSquadPoint, type ProjectedPoint } from './squadProjection';
import {
  advanceSquad, createSquadResult, createSquadState, getSquadHudSnapshot, setSquadPaused, startSquadRun,
} from './squadSimulation';
import type { SquadEvent, SquadGateSide, SquadHudSnapshot, SquadResult, SquadRunSetup, SquadState } from './squadTypes';

export type SquadSceneCallbacks = {
  onHud(snapshot: SquadHudSnapshot): void;
  onEvent(event: SquadEvent): void;
  onCountdown(value: 0 | 1 | 2 | 3): void;
  onFinished(result: SquadResult): void;
  onError(error: Error): void;
};

const UNIT_HEIGHT_M = 1.2;
const LEADER_SCALE = 1.25;
const FRAME_CONTENT_PX = 336; // tallest pose inside the 384px back-view frame
const FRAME_ORIGIN_Y = 360 / 384; // feet row of the back-view frame
const ENEMY_TINT = 0x2c2440;
const BOSS_TINT = { mid: 0x3b2a5c, final: 0x2a1030 } as const;
const BOSS_HEIGHT_M = { mid: 3.6, final: 4.2 } as const;
const POOL = { units: 80, enemies: 80, gates: 4, crates: 4 } as const;
const COUNTDOWN_MS = 3000;
const HUD_INTERVAL_MS = 250;
const FINISH_DELAY_MS = 1200;
const PUFF_MS = 350;
const GATE_HEIGHT_M = 2.2;
const CRATE_HALF_HEIGHT_M = 0.8;
const RAIL_X_M = 5.4;
const CAMERA_FOLLOW = 0.7; // share of the squad's x the camera follows
const REWARD_LABELS = { fireRate: '연사↑', damage: '공격↑', multishot: '발사↑' } as const;

/** Closer objects draw on top: depth in metres maps to a descending Phaser depth. */
const worldDepth = (depth: number): number => 10000 - depth * 10;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function labelStyle(sizePx: number): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: 'Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif',
    fontSize: `${Math.round(sizePx)}px`,
    fontStyle: 'bold',
    color: '#ffffff',
    stroke: '#1b2340',
    strokeThickness: 4,
  };
}

function gateText(side: SquadGateSide): string {
  if (side.kind === 'multiply') return `×${side.factor}`;
  if (side.value > 0) return `+${side.value}`;
  return side.value < 0 ? `−${Math.abs(side.value)}` : '0';
}

function gateColor(side: SquadGateSide): number {
  if (side.kind === 'multiply' || side.value > 0) return 0x3d8bff;
  return side.value < 0 ? 0xff4d5e : 0x9aa3b5;
}

export class SquadScene extends Phaser.Scene {
  private setup!: SquadRunSetup;
  // TEMP(P01-T01): the first hero stands in for the whole squad until P02-T01 draws all three heroes.
  private characterId!: CharacterId;
  private state!: SquadState;
  private bridge!: SquadInputBridge;
  private callbacks!: SquadSceneCallbacks;
  private idleTexture = '';
  private countdownRemainingMs = COUNTDOWN_MS;
  private countdownValue: 0 | 1 | 2 | 3 = 3;
  private scenery!: Phaser.GameObjects.Graphics;
  private projectileArt!: Phaser.GameObjects.Graphics;
  private puffArt!: Phaser.GameObjects.Graphics;
  private unitSprites: Phaser.GameObjects.Sprite[] = [];
  private enemyImages: Phaser.GameObjects.Image[] = [];
  private gateArt: Phaser.GameObjects.Graphics[] = [];
  private gateLabels: Phaser.GameObjects.Text[] = [];
  private crateArt: Phaser.GameObjects.Graphics[] = [];
  private crateLabels: Phaser.GameObjects.Text[] = [];
  private bossAura!: Phaser.GameObjects.Graphics;
  private bossImage!: Phaser.GameObjects.Image;
  private bossLabel!: Phaser.GameObjects.Text;
  private unitCount!: Phaser.GameObjects.Text;
  private puffs: { x: number; z: number; ageMs: number }[] = [];
  private lastHud: SquadHudSnapshot | null = null;
  private hudElapsedMs = 0;
  private finishScheduled = false;
  private readonly textureHeights = new Map<string, number>();

  constructor() {
    super({ key: 'SquadScene' });
  }

  preload(): void {
    this.setup = this.registry.get('squadSetup') as SquadRunSetup;
    this.characterId = this.setup.heroes[0].characterId;
    this.callbacks = this.registry.get('squadCallbacks') as SquadSceneCallbacks;
    for (const frames of Object.values(getSquadBackFrames(this.characterId))) {
      for (const frame of frames) this.load.image(frame.textureKey, frame.url);
    }
    // Bosses may wear a deployed hero's shadow, so every character's shadow is loaded.
    for (const { id } of CHARACTERS) {
      const shadow = getSquadShadowTexture(id);
      this.load.image(shadow.textureKey, shadow.url);
    }
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.handleLoadError, this);
  }

  create(): void {
    this.bridge = this.registry.get('squadInputBridge') as SquadInputBridge;
    this.state = createSquadState(this.setup);
    const frames = getSquadBackFrames(this.characterId);
    this.idleTexture = frames['back-idle'][0].textureKey;
    for (const name of ['back-run', 'back-attack'] as const) {
      const key = `${this.characterId}:squad:${name}`;
      if (this.anims.exists(key)) continue;
      this.anims.create({ key, frames: frames[name].map(({ textureKey }) => ({ key: textureKey })), frameRate: 12, repeat: -1 });
    }

    this.scenery = this.add.graphics().setDepth(0);
    this.projectileArt = this.add.graphics().setDepth(9500);
    this.puffArt = this.add.graphics().setDepth(9600);
    const firstShadow = getSquadShadowTexture(this.state.enemyRoster[0]).textureKey;
    for (let index = 0; index < POOL.units; index += 1) {
      this.unitSprites.push(this.add.sprite(0, 0, this.idleTexture).setOrigin(0.5, FRAME_ORIGIN_Y).setVisible(false));
    }
    for (let index = 0; index < POOL.enemies; index += 1) {
      this.enemyImages.push(this.add.image(0, 0, firstShadow).setOrigin(0.5, 1).setTint(ENEMY_TINT).setVisible(false));
    }
    for (let index = 0; index < POOL.gates; index += 1) {
      this.gateArt.push(this.add.graphics());
      this.gateLabels.push(this.add.text(0, 0, '', labelStyle(24)).setOrigin(0.5).setVisible(false));
      this.gateLabels.push(this.add.text(0, 0, '', labelStyle(24)).setOrigin(0.5).setVisible(false));
    }
    for (let index = 0; index < POOL.crates; index += 1) {
      this.crateArt.push(this.add.graphics());
      this.crateLabels.push(this.add.text(0, 0, '', labelStyle(20)).setOrigin(0.5).setVisible(false));
      this.crateLabels.push(this.add.text(0, 0, '', labelStyle(16)).setOrigin(0.5).setVisible(false));
    }
    this.bossAura = this.add.graphics();
    this.bossImage = this.add.image(0, 0, firstShadow).setOrigin(0.5, 1).setVisible(false);
    this.bossLabel = this.add.text(0, 0, '', labelStyle(32)).setOrigin(0.5).setVisible(false);
    this.unitCount = this.add.text(0, 0, '', labelStyle(28)).setOrigin(0.5).setDepth(9800);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => this.bridge.beginDrag(pointer.x, this.state.x));
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) this.bridge.moveDrag(pointer.x);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => this.bridge.endDrag());
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, () => this.bridge.endDrag());
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.callbacks.onCountdown(3);
    this.publishHud(0, true);
    this.renderWorld(0);
    if (this.registry.get('paused')) this.setPaused(true);
  }

  update(time: number, deltaMs: number): void {
    if (!this.state) return;
    if (this.state.phase === 'ready') {
      this.countdownRemainingMs -= deltaMs;
      const next = Math.max(0, Math.ceil(this.countdownRemainingMs / 1000)) as 0 | 1 | 2 | 3;
      while (this.countdownValue > next) {
        this.countdownValue = (this.countdownValue - 1) as 0 | 1 | 2 | 3;
        this.callbacks.onCountdown(this.countdownValue);
      }
      if (this.countdownRemainingMs <= 0) {
        this.bridge.clear();
        startSquadRun(this.state);
      }
    } else if (this.state.phase === 'running') {
      const unitsBefore = this.state.units;
      this.handleEvents(advanceSquad(this.state, deltaMs, this.bridge.read()), unitsBefore);
    }
    for (const puff of this.puffs) puff.ageMs += deltaMs;
    this.puffs = this.puffs.filter((puff) => puff.ageMs < PUFF_MS);
    this.publishHud(deltaMs);
    this.renderWorld(time);
  }

  setPaused(paused: boolean): void {
    this.registry.set('paused', paused);
    this.bridge?.clear();
    if (!this.state) return;
    setSquadPaused(this.state, paused);
    this.publishHud(0, true);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  private handleEvents(events: SquadEvent[], unitsBefore: number): void {
    const formation = getFormationOffsets(unitsBefore);
    let lostSoFar = 0;
    for (const event of events) {
      this.callbacks.onEvent(event);
      if (event.type === 'units-lost' && event.count > 0) {
        for (let index = 0; index < Math.min(event.count, 6); index += 1) {
          const offset = formation[formation.length - 1 - lostSoFar - index];
          if (offset) this.puffs.push({ x: this.state.x + offset.dx, z: this.state.z + offset.dz, ageMs: 0 });
        }
        lostSoFar += event.count;
      } else if (event.type === 'finished' && !this.finishScheduled) {
        this.finishScheduled = true;
        this.bridge.clear();
        this.time.delayedCall(FINISH_DELAY_MS, () => this.callbacks.onFinished(createSquadResult(this.state, new Date())));
      }
    }
  }

  private publishHud(deltaMs: number, force = false): void {
    this.hudElapsedMs += deltaMs;
    const next = getSquadHudSnapshot(this.state);
    const previous = this.lastHud;
    const changed = !previous || previous.units !== next.units || previous.section !== next.section
      || previous.phase !== next.phase || previous.boss?.hp !== next.boss?.hp
      || previous.upgrades.fireRate !== next.upgrades.fireRate || previous.upgrades.damage !== next.upgrades.damage
      || previous.upgrades.multishot !== next.upgrades.multishot;
    if (!force && !changed && this.hudElapsedMs < HUD_INTERVAL_MS) return;
    this.lastHud = next;
    this.hudElapsedMs = 0;
    this.callbacks.onHud(next);
  }

  private project(x: number, heightM: number, z: number): ProjectedPoint | null {
    return projectSquadPoint(x, heightM, z, this.state.z, this.state.x * CAMERA_FOLLOW);
  }

  private textureHeight(key: string): number {
    let height = this.textureHeights.get(key);
    if (height === undefined) {
      height = (this.textures.get(key).getSourceImage() as HTMLImageElement).height || 1;
      this.textureHeights.set(key, height);
    }
    return height;
  }

  private renderWorld(time: number): void {
    const style = SQUAD_SECTION_STYLES[this.state.section];
    const palette = getBiomeById(getSquadSection(this.state.section).biomeId).palette;
    this.drawScenery(style, palette);
    this.drawGates();
    this.drawCrates();
    this.drawEnemies(time);
    this.drawBoss();
    this.drawSquad();
    this.drawProjectiles();
    this.drawPuffs();
  }

  private fillQuad(graphics: Phaser.GameObjects.Graphics, points: (ProjectedPoint | null)[]): void {
    if (points.some((point) => point === null)) return;
    graphics.fillPoints((points as ProjectedPoint[]).map(({ x, y }) => new Phaser.Math.Vector2(x, y)), true);
  }

  private drawScenery(style: SquadSectionStyle, palette: Readonly<{ sky: number; far: number; ground: number }>): void {
    const graphics = this.scenery.clear();
    const { width, height } = SQUAD_VIEWPORT;
    const horizon = SQUAD_CAMERA.horizonY;
    graphics.fillGradientStyle(palette.sky, palette.sky, palette.far, palette.far, 1);
    graphics.fillRect(0, 0, width, horizon + 2);
    graphics.fillStyle(palette.ground, 1);
    graphics.fillRect(0, horizon, width, height - horizon);

    const nearZ = this.state.z - SQUAD_CAMERA.backM + SQUAD_CAMERA.nearM + 0.01;
    const farZ = this.state.z - SQUAD_CAMERA.backM + SQUAD_CAMERA.farM - 0.01;
    const half = SQUAD_CONFIG.roadHalfWidthM;
    graphics.fillStyle(style.road, 1);
    this.fillQuad(graphics, [this.project(-half, 0, nearZ), this.project(-half, 0, farZ), this.project(half, 0, farZ), this.project(half, 0, nearZ)]);
    graphics.fillStyle(style.roadEdge, 1);
    for (const [inner, outer] of [[-half + 0.25, -half], [half - 0.25, half]]) {
      this.fillQuad(graphics, [this.project(outer, 0, nearZ), this.project(outer, 0, farZ), this.project(inner, 0, farZ), this.project(inner, 0, nearZ)]);
    }

    graphics.fillStyle(style.lane, 0.85);
    for (let dashZ = Math.floor(nearZ / 6) * 6; dashZ < farZ; dashZ += 6) {
      const start = Math.max(dashZ, nearZ);
      const end = Math.min(dashZ + 3, farZ);
      if (end <= start) continue;
      this.fillQuad(graphics, [this.project(-0.09, 0, start), this.project(-0.09, 0, end), this.project(0.09, 0, end), this.project(0.09, 0, start)]);
    }

    for (const side of [-RAIL_X_M, RAIL_X_M]) {
      for (let postZ = Math.ceil(nearZ / 4) * 4; postZ < farZ; postZ += 4) {
        const base = this.project(side, 0, postZ);
        const top = this.project(side, 1, postZ);
        if (!base || !top) continue;
        graphics.lineStyle(Math.max(1, 0.15 * base.scale), style.rail, 1);
        graphics.lineBetween(base.x, base.y, top.x, top.y);
      }
      const near = this.project(side, 1, nearZ);
      const far = this.project(side, 1, farZ);
      if (near && far) {
        graphics.lineStyle(Math.max(2, 0.08 * near.scale), style.rail, 1);
        graphics.lineBetween(near.x, near.y, far.x, far.y);
      }
    }
  }

  private drawGates(): void {
    const visible = this.state.gates
      .filter((gate) => !gate.passed && this.project(0, 0, gate.z))
      .sort((left, right) => left.z - right.z)
      .slice(0, POOL.gates);
    this.gateArt.forEach((graphics, index) => {
      graphics.clear();
      const gate = visible[index];
      const labels = [this.gateLabels[index * 2], this.gateLabels[index * 2 + 1]];
      if (!gate) {
        labels.forEach((label) => label.setVisible(false));
        return;
      }
      const sides = [[gate.left, -SQUAD_CONFIG.roadHalfWidthM, 0], [gate.right, 0, SQUAD_CONFIG.roadHalfWidthM]] as const;
      sides.forEach(([side, minX, maxX], sideIndex) => {
        const bottomLeft = this.project(minX, 0, gate.z)!;
        const topRight = this.project(maxX, GATE_HEIGHT_M, gate.z)!;
        const rectWidth = topRight.x - bottomLeft.x;
        const rectHeight = bottomLeft.y - topRight.y;
        graphics.fillStyle(gateColor(side), 0.55);
        graphics.fillRect(bottomLeft.x, topRight.y, rectWidth, rectHeight);
        graphics.lineStyle(2, 0xffffff, 0.9);
        graphics.strokeRect(bottomLeft.x, topRight.y, rectWidth, rectHeight);
        const labelPoint = this.project((minX + maxX) / 2, 1.3, gate.z)!;
        labels[sideIndex].setText(gateText(side)).setFontSize(Math.round(clamp(bottomLeft.scale * 0.9, 12, 64)))
          .setPosition(labelPoint.x, labelPoint.y).setDepth(worldDepth(bottomLeft.depth) + 1).setVisible(true);
      });
      graphics.setDepth(worldDepth(this.project(0, 0, gate.z)!.depth));
    });
  }

  private drawCrates(): void {
    const visible = this.state.crates
      .filter((crate) => !crate.broken && !crate.passed && this.project(crate.x, 0, crate.z))
      .sort((left, right) => left.z - right.z)
      .slice(0, POOL.crates);
    this.crateArt.forEach((graphics, index) => {
      graphics.clear();
      const crate = visible[index];
      const [hpLabel, rewardLabel] = [this.crateLabels[index * 2], this.crateLabels[index * 2 + 1]];
      if (!crate) {
        hpLabel.setVisible(false);
        rewardLabel.setVisible(false);
        return;
      }
      const bottomLeft = this.project(crate.x - SQUAD_CONFIG.crateHalfWidthM, 0, crate.z)!;
      const topRight = this.project(crate.x + SQUAD_CONFIG.crateHalfWidthM, CRATE_HALF_HEIGHT_M * 2, crate.z)!;
      const depth = worldDepth(bottomLeft.depth);
      graphics.fillStyle(0xa8743a, 1);
      graphics.fillRect(bottomLeft.x, topRight.y, topRight.x - bottomLeft.x, bottomLeft.y - topRight.y);
      graphics.lineStyle(Math.max(2, 0.08 * bottomLeft.scale), 0xf3c66b, 1);
      graphics.strokeRect(bottomLeft.x, topRight.y, topRight.x - bottomLeft.x, bottomLeft.y - topRight.y);
      graphics.setDepth(depth);
      const middle = this.project(crate.x, CRATE_HALF_HEIGHT_M, crate.z)!;
      const above = this.project(crate.x, CRATE_HALF_HEIGHT_M * 2 + 0.4, crate.z)!;
      hpLabel.setText(String(Math.ceil(crate.hp))).setFontSize(Math.round(clamp(bottomLeft.scale * 0.7, 12, 48)))
        .setPosition(middle.x, middle.y).setDepth(depth + 1).setVisible(true);
      rewardLabel.setText(REWARD_LABELS[crate.reward]).setFontSize(Math.round(clamp(bottomLeft.scale * 0.5, 10, 32)))
        .setPosition(above.x, above.y).setDepth(depth + 1).setVisible(true);
    });
  }

  private drawEnemies(time: number): void {
    const visible = this.state.enemies
      .filter((enemy) => enemy.alive && this.project(enemy.x, 0, enemy.z))
      .sort((left, right) => left.z - right.z)
      .slice(0, POOL.enemies);
    this.enemyImages.forEach((image, index) => {
      const enemy = visible[index];
      if (!enemy) {
        image.setVisible(false);
        return;
      }
      const point = this.project(enemy.x, 0, enemy.z)!;
      const key = getSquadShadowTexture(enemy.characterId).textureKey;
      if (image.texture.key !== key) image.setTexture(key);
      const bob = Math.sin((time + index * 97) / 120) * 0.06 * point.scale;
      image.setScale((UNIT_HEIGHT_M * point.scale) / this.textureHeight(key))
        .setPosition(point.x, point.y + bob).setDepth(worldDepth(point.depth)).setVisible(true);
    });
  }

  private drawBoss(): void {
    this.bossAura.clear();
    const boss = this.state.bosses
      .filter((candidate) => !candidate.defeated && !candidate.settled && this.project(0, 0, candidate.z))
      .sort((left, right) => left.z - right.z)[0];
    if (!boss) {
      this.bossImage.setVisible(false);
      this.bossLabel.setVisible(false);
      return;
    }
    const point = this.project(0, 0, boss.z)!;
    const key = getSquadShadowTexture(boss.characterId).textureKey;
    if (this.bossImage.texture.key !== key) this.bossImage.setTexture(key);
    const heightM = BOSS_HEIGHT_M[boss.kind];
    const depth = worldDepth(point.depth);
    if (boss.kind === 'final') {
      const centre = this.project(0, heightM / 2, boss.z)!;
      this.bossAura.fillStyle(0xff3355, 0.25).fillCircle(centre.x, centre.y, 2.4 * point.scale).setDepth(depth - 1);
    }
    this.bossImage.setTint(BOSS_TINT[boss.kind]).setScale((heightM * point.scale) / this.textureHeight(key))
      .setPosition(point.x, point.y).setDepth(depth).setVisible(true);
    const label = this.project(0, heightM + 0.4, boss.z)!;
    this.bossLabel.setText(String(Math.max(0, Math.ceil(boss.hp)))).setFontSize(Math.round(clamp(point.scale * 1.2, 16, 72)))
      .setPosition(label.x, label.y).setDepth(depth + 1).setVisible(true);
  }

  private drawSquad(): void {
    const offsets = getFormationOffsets(this.state.units);
    const running = this.state.phase === 'running' || this.state.phase === 'paused';
    const animation = `${this.characterId}:squad:${this.state.firing ? 'back-attack' : 'back-run'}`;
    this.unitSprites.forEach((sprite, index) => {
      const offset = offsets[index];
      const point = offset && this.project(this.state.x + offset.dx, 0, this.state.z + offset.dz);
      if (!point) {
        sprite.setVisible(false);
        return;
      }
      if (running) {
        if (sprite.anims.currentAnim?.key !== animation || !sprite.anims.isPlaying) sprite.play({ key: animation, startFrame: index % 8 });
      } else if (sprite.texture.key !== this.idleTexture || sprite.anims.isPlaying) {
        sprite.anims.stop();
        sprite.setTexture(this.idleTexture);
      }
      const scale = (UNIT_HEIGHT_M * point.scale * (index === 0 ? LEADER_SCALE : 1)) / FRAME_CONTENT_PX;
      sprite.setScale(scale).setPosition(point.x, point.y).setDepth(worldDepth(point.depth)).setVisible(true);
    });
    const leader = offsets[0] && this.project(this.state.x, 1.9, this.state.z + offsets[0].dz);
    if (leader) {
      this.unitCount.setText(String(this.state.units)).setFontSize(Math.round(clamp(leader.scale * 0.7, 18, 48)))
        .setPosition(leader.x, leader.y).setVisible(true);
    } else {
      this.unitCount.setVisible(false);
    }
  }

  private drawProjectiles(): void {
    const graphics = this.projectileArt.clear();
    const style = SQUAD_PROJECTILE_STYLES[this.characterId];
    for (const projectile of this.state.projectiles) {
      if (!projectile.alive) continue;
      const point = this.project(projectile.x, 0.9, projectile.z);
      if (!point) continue;
      const radius = Math.max(3, 0.18 * point.scale);
      graphics.fillStyle(style.color, 1);
      graphics.lineStyle(2, style.accent, 1);
      if (style.kind === 'cloud') {
        graphics.fillCircle(point.x - radius * 0.6, point.y, radius * 0.7);
        graphics.fillCircle(point.x + radius * 0.6, point.y, radius * 0.7);
        graphics.fillCircle(point.x, point.y - radius * 0.4, radius * 0.8);
        graphics.strokeCircle(point.x, point.y - radius * 0.4, radius * 0.8);
      } else if (style.kind === 'flame') {
        graphics.fillEllipse(point.x, point.y, radius * 1.2, radius * 1.6 * 1.2);
      } else if (style.kind === 'note') {
        graphics.fillCircle(point.x, point.y, radius);
        graphics.lineBetween(point.x + radius, point.y, point.x + radius, point.y - radius * 2);
      } else {
        // pellet and bell: a filled shot with an accent ring
        graphics.fillCircle(point.x, point.y, radius);
        graphics.strokeCircle(point.x, point.y, radius);
      }
    }
  }

  private drawPuffs(): void {
    const graphics = this.puffArt.clear();
    for (const puff of this.puffs) {
      const point = this.project(puff.x, 0.6, puff.z);
      if (!point) continue;
      const progress = puff.ageMs / PUFF_MS;
      graphics.fillStyle(0xffffff, 0.6 * (1 - progress));
      graphics.fillCircle(point.x, point.y, (0.2 + 0.4 * progress) * point.scale);
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const side = event.code === 'ArrowLeft' || event.code === 'KeyA' ? 'left'
      : event.code === 'ArrowRight' || event.code === 'KeyD' ? 'right' : null;
    if (!side) return;
    if (event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) this.bridge.setAxisKey(side, true);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') this.bridge.setAxisKey('left', false);
    if (event.code === 'ArrowRight' || event.code === 'KeyD') this.bridge.setAxisKey('right', false);
  };

  private readonly handleBlur = (): void => {
    this.bridge.clear();
  };

  private handleLoadError(file: { key: string }): void {
    this.callbacks.onError(new Error(`게임 그림을 불러오지 못했습니다: ${file.key}`));
  }

  private cleanup(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.handleLoadError, this);
  }
}
