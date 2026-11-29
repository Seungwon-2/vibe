import Phaser from 'phaser';
import { CHARACTERS, getCharacter } from '../characters/characterCatalog';
import type { CharacterId } from '../characters/characterTypes';
import { getBiomeById } from '../visuals/runnerBiomes';
import {
  SQUAD_BIOME_STYLES, SQUAD_HERO_SHORT_NAMES, SQUAD_PROJECTILE_STYLES, getSquadBackFrames, getSquadShadowTexture,
  type SquadSectionStyle,
} from './squadAssets';
import { SQUAD_CONFIG } from './squadConfig';
import { HERO_OFFSETS, getFormationOffsets, getFormationRadius } from './squadFormation';
import type { SquadInputBridge } from './SquadInput';
import { SQUAD_CAMERA, SQUAD_VIEWPORT, projectSquadPoint, type ProjectedPoint } from './squadProjection';
import {
  advanceSquad, createSquadResult, createSquadState, getSquadHudSnapshot, setSquadPaused, startSquadRun,
} from './squadSimulation';
import { getSquadSkill, type SquadSkillKind } from './squadSkills';
import type { SquadEvent, SquadGateSide, SquadHudSnapshot, SquadResult, SquadRunSetup, SquadState } from './squadTypes';

export type SquadSceneCallbacks = {
  onHud(snapshot: SquadHudSnapshot): void;
  onEvent(event: SquadEvent): void;
  onCountdown(value: 0 | 1 | 2 | 3): void;
  onFinished(result: SquadResult): void;
  onError(error: Error): void;
};

const UNIT_HEIGHT_M = 1.2;
const HERO_SCALE = 1.6; // 1.3 in the plan; the front row stands farther from the camera, so perspective ate most of 1.3
const HERO_LABEL_HEIGHT_M = 2.2;
const UNIT_COUNT_HEIGHT_M = 2.8; // above the centre hero's name tag
const SOLDIER_POOL = SQUAD_CONFIG.drawnUnitCap - HERO_OFFSETS.length;
const SKILL_FLASH_MS: Readonly<Partial<Record<SquadSkillKind, number>>> = { area: 400, pierce: 300, shockwave: 400 };
const DAMAGE_MERGE_MS = 250; // hits on one target within this window float as one number
const DAMAGE_FLOAT_MS = 700;
const DAMAGE_POOL = 24;
const FRAME_CONTENT_PX = 336; // tallest pose inside the 384px back-view frame
const FRAME_ORIGIN_Y = 360 / 384; // feet row of the back-view frame
const ENEMY_TINT = 0x2c2440;
const BOSS_TINT = { mid: 0x3b2a5c, final: 0x2a1030 } as const;
const BOSS_HEIGHT_M = { mid: 3.6, final: 4.2 } as const;
const POOL = { enemies: 80, gates: 4, crates: 4 } as const;
const COUNTDOWN_MS = 3000;
const HUD_INTERVAL_MS = 250;
const FINISH_DELAY_MS = 1200;
const PUFF_MS = 350;
const GATE_HEIGHT_M = 2.2;
const CRATE_HALF_HEIGHT_M = 0.8;
const RAIL_X_M = 5.4;
const RAIL_HALF_WIDTH_M = 0.07;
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
  private state!: SquadState;
  private bridge!: SquadInputBridge;
  private callbacks!: SquadSceneCallbacks;
  private readonly idleTextures = new Map<CharacterId, string>();
  private countdownRemainingMs = COUNTDOWN_MS;
  private countdownValue: 0 | 1 | 2 | 3 = 3;
  private scenery!: Phaser.GameObjects.Graphics;
  private projectileArt!: Phaser.GameObjects.Graphics;
  private effectArt!: Phaser.GameObjects.Graphics;
  private noteArt!: Phaser.GameObjects.Graphics;
  private puffArt!: Phaser.GameObjects.Graphics;
  private heroSprites: Phaser.GameObjects.Sprite[] = [];
  private heroLabels: Phaser.GameObjects.Text[] = [];
  private heroRingArt!: Phaser.GameObjects.Graphics;
  private unitSprites: Phaser.GameObjects.Sprite[] = [];
  private damageTexts: { text: Phaser.GameObjects.Text; x: number; z: number; heightM: number; ageMs: number }[] = [];
  private readonly pendingDamage = new Map<string, { amount: number; x: number; z: number; heightM: number; skill: boolean; ageMs: number }>();
  private skillFlashes: { kind: SquadSkillKind; x: number; z: number; rangeM: number; halfWidthM: number; ageMs: number }[] = [];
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
    this.callbacks = this.registry.get('squadCallbacks') as SquadSceneCallbacks;
    for (const { characterId } of this.setup.heroes) {
      for (const frames of Object.values(getSquadBackFrames(characterId))) {
        for (const frame of frames) this.load.image(frame.textureKey, frame.url);
      }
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
    for (const { characterId } of this.setup.heroes) {
      const frames = getSquadBackFrames(characterId);
      this.idleTextures.set(characterId, frames['back-idle'][0].textureKey);
      for (const name of ['back-run', 'back-attack'] as const) {
        const key = `${characterId}:squad:${name}`;
        if (this.anims.exists(key)) continue;
        this.anims.create({ key, frames: frames[name].map(({ textureKey }) => ({ key: textureKey })), frameRate: 12, repeat: -1 });
      }
    }

    this.scenery = this.add.graphics().setDepth(0);
    this.heroRingArt = this.add.graphics().setDepth(1); // on the road, under every sprite
    this.projectileArt = this.add.graphics().setDepth(9500);
    this.effectArt = this.add.graphics().setDepth(9550);
    this.noteArt = this.add.graphics().setDepth(9900); // above the squad sprites (~9880)
    this.puffArt = this.add.graphics().setDepth(9600);
    const firstShadow = getSquadShadowTexture(this.state.enemyRoster[0]).textureKey;
    this.state.heroes.forEach(({ characterId }) => {
      this.heroSprites.push(this.add.sprite(0, 0, this.idleTexture(characterId)).setOrigin(0.5, FRAME_ORIGIN_Y).setVisible(false));
      this.heroLabels.push(this.add.text(0, 0, SQUAD_HERO_SHORT_NAMES[characterId], labelStyle(14)).setOrigin(0.5).setVisible(false));
    });
    for (let index = 0; index < SOLDIER_POOL; index += 1) {
      const texture = this.idleTexture(this.soldierHero(index));
      this.unitSprites.push(this.add.sprite(0, 0, texture).setOrigin(0.5, FRAME_ORIGIN_Y).setVisible(false));
    }
    for (let index = 0; index < DAMAGE_POOL; index += 1) {
      const text = this.add.text(0, 0, '', labelStyle(18)).setOrigin(0.5).setDepth(9950).setVisible(false);
      this.damageTexts.push({ text, x: 0, z: 0, heightM: 0, ageMs: DAMAGE_FLOAT_MS });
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
    this.ageEffects(deltaMs);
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
      } else if (event.type === 'skill-cast') {
        const skill = getSquadSkill(event.characterId);
        if (SKILL_FLASH_MS[skill.kind] !== undefined) {
          this.skillFlashes.push({
            kind: skill.kind, x: this.state.x, z: this.state.z, rangeM: skill.rangeM, halfWidthM: skill.halfWidthM, ageMs: 0,
          });
        }
      } else if (event.type === 'damage') {
        const pending = this.pendingDamage.get(event.targetId);
        if (pending) {
          pending.amount += event.amount;
          pending.skill ||= event.source === 'skill';
        } else {
          this.pendingDamage.set(event.targetId, {
            amount: event.amount, x: event.x, z: event.z, heightM: event.kind === 'boss' ? 5.4 : 1.6, // boss numbers start above its HP label (4.6m)
            skill: event.source === 'skill', ageMs: 0,
          });
        }
      } else if (event.type === 'finished' && !this.finishScheduled) {
        this.finishScheduled = true;
        this.bridge.clear();
        this.time.delayedCall(FINISH_DELAY_MS, () => this.callbacks.onFinished(createSquadResult(this.state, new Date())));
      }
    }
  }

  /** Ages skill flashes and turns damage gathered for DAMAGE_MERGE_MS into floating numbers. */
  private ageEffects(deltaMs: number): void {
    for (const flash of this.skillFlashes) flash.ageMs += deltaMs;
    this.skillFlashes = this.skillFlashes.filter((flash) => flash.ageMs < (SKILL_FLASH_MS[flash.kind] ?? 0));
    for (const floating of this.damageTexts) floating.ageMs += deltaMs;
    for (const [targetId, pending] of this.pendingDamage) {
      pending.ageMs += deltaMs;
      if (pending.ageMs < DAMAGE_MERGE_MS) continue;
      this.pendingDamage.delete(targetId);
      // Reuse a finished number, or the oldest one when all are still floating.
      const slot = this.damageTexts.reduce((oldest, candidate) => (candidate.ageMs > oldest.ageMs ? candidate : oldest));
      slot.x = pending.x;
      slot.z = pending.z;
      slot.heightM = pending.heightM;
      slot.ageMs = 0;
      slot.text.setText(String(Math.round(pending.amount))).setColor(pending.skill ? '#ffd84d' : '#ffffff');
    }
  }

  private publishHud(deltaMs: number, force = false): void {
    this.hudElapsedMs += deltaMs;
    const next = getSquadHudSnapshot(this.state);
    const previous = this.lastHud;
    const changed = !previous || previous.units !== next.units || previous.section !== next.section
      || previous.phase !== next.phase || previous.boss?.hp !== next.boss?.hp
      || previous.upgrades.fireRate !== next.upgrades.fireRate || previous.upgrades.damage !== next.upgrades.damage
      || previous.upgrades.multishot !== next.upgrades.multishot
      // A skill becoming ready or being cast updates its card at once rather than on the next interval.
      || previous.skills.some((skill, slot) => (skill.readyInMs <= 0) !== (next.skills[slot].readyInMs <= 0));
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
    const { biomeId } = this.state.sections[this.state.section - 1];
    const style = SQUAD_BIOME_STYLES[biomeId];
    const palette = getBiomeById(biomeId).palette;
    this.drawScenery(style, palette);
    this.drawGates();
    this.drawCrates();
    this.drawEnemies(time);
    this.drawBoss();
    this.drawSquad();
    this.drawProjectiles();
    this.drawSkillEffects(time);
    this.drawPuffs();
    this.drawDamageNumbers();
  }

  private idleTexture(characterId: CharacterId): string {
    return this.idleTextures.get(characterId) ?? '';
  }

  /** Soldiers cycle through the three heroes' clones so the crowd mixes all of them. */
  private soldierHero(index: number): CharacterId {
    return this.setup.heroes[index % this.setup.heroes.length].characterId;
  }

  private animateSprite(sprite: Phaser.GameObjects.Sprite, characterId: CharacterId, running: boolean, startFrame: number): void {
    if (running) {
      const animation = `${characterId}:squad:${this.state.firing ? 'back-attack' : 'back-run'}`;
      if (sprite.anims.currentAnim?.key !== animation || !sprite.anims.isPlaying) sprite.play({ key: animation, startFrame });
    } else if (sprite.texture.key !== this.idleTexture(characterId) || sprite.anims.isPlaying) {
      sprite.anims.stop();
      sprite.setTexture(this.idleTexture(characterId));
    }
  }

  /** Strokes or fills an ellipse lying on the road; parts behind the camera are skipped. */
  private groundEllipse(
    graphics: Phaser.GameObjects.Graphics, x: number, z: number, radiusX: number, radiusZ: number, heightM: number, fill: boolean,
  ): void {
    const points: Phaser.Math.Vector2[] = [];
    for (let step = 0; step <= 32; step += 1) {
      const angle = (step / 32) * Math.PI * 2;
      const point = this.project(x + radiusX * Math.cos(angle), heightM, z + radiusZ * Math.sin(angle));
      if (point) points.push(new Phaser.Math.Vector2(point.x, point.y));
    }
    if (points.length < 3) return;
    if (fill) graphics.fillPoints(points, true);
    else graphics.strokePoints(points, false);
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
      // The top bar narrows with distance; one line sized at the near plane drew a band about 48px wide all the way.
      graphics.fillStyle(style.rail, 1);
      this.fillQuad(graphics, [
        this.project(side - RAIL_HALF_WIDTH_M, 1, nearZ), this.project(side - RAIL_HALF_WIDTH_M, 1, farZ),
        this.project(side + RAIL_HALF_WIDTH_M, 1, farZ), this.project(side + RAIL_HALF_WIDTH_M, 1, nearZ),
      ]);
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
    const running = this.state.phase === 'running' || this.state.phase === 'paused';
    const rings = this.heroRingArt.clear();
    this.state.heroes.forEach(({ characterId }, slot) => {
      const sprite = this.heroSprites[slot];
      const label = this.heroLabels[slot];
      const { dx, dz } = HERO_OFFSETS[slot];
      // A ring in the hero's colour marks the front row on the road.
      rings.fillStyle(Phaser.Display.Color.HexStringToColor(getCharacter(characterId).accentColor).color, 0.45);
      this.groundEllipse(rings, this.state.x + dx, this.state.z + dz, 0.45, 0.3, 0.02, true);
      const point = this.project(this.state.x + dx, 0, this.state.z + dz);
      const tag = this.project(this.state.x + dx, HERO_LABEL_HEIGHT_M, this.state.z + dz);
      if (!point || !tag) {
        sprite.setVisible(false);
        label.setVisible(false);
        return;
      }
      this.animateSprite(sprite, characterId, running, slot * 3);
      const depth = worldDepth(point.depth);
      sprite.setScale((UNIT_HEIGHT_M * HERO_SCALE * point.scale) / FRAME_CONTENT_PX)
        .setPosition(point.x, point.y).setDepth(depth).setVisible(true);
      label.setFontSize(Math.round(clamp(point.scale * 0.32, 10, 18))).setPosition(tag.x, tag.y).setDepth(depth + 1).setVisible(true);
    });

    const offsets = getFormationOffsets(this.state.units).slice(0, SOLDIER_POOL);
    this.unitSprites.forEach((sprite, index) => {
      const offset = offsets[index];
      const point = offset && this.project(this.state.x + offset.dx, 0, this.state.z + offset.dz);
      if (!point) {
        sprite.setVisible(false);
        return;
      }
      this.animateSprite(sprite, this.soldierHero(index), running, index % 8);
      sprite.setScale((UNIT_HEIGHT_M * point.scale) / FRAME_CONTENT_PX)
        .setPosition(point.x, point.y).setDepth(worldDepth(point.depth)).setVisible(true);
    });

    const centre = HERO_OFFSETS[1];
    const count = this.project(this.state.x + centre.dx, UNIT_COUNT_HEIGHT_M, this.state.z + centre.dz);
    if (count) {
      this.unitCount.setText(String(this.state.units)).setFontSize(Math.round(clamp(count.scale * 0.7, 18, 48)))
        .setPosition(count.x, count.y).setVisible(true);
    } else {
      this.unitCount.setVisible(false);
    }
  }

  private drawProjectiles(): void {
    const graphics = this.projectileArt.clear();
    for (const projectile of this.state.projectiles) {
      if (!projectile.alive) continue;
      const point = this.project(projectile.x, 0.9, projectile.z);
      if (!point) continue;
      const shooter = projectile.source === 'soldier' ? this.soldierHero(projectile.id) : this.setup.heroes[projectile.source].characterId;
      const style = SQUAD_PROJECTILE_STYLES[shooter];
      const radius = Math.max(3, 0.18 * point.scale) * (projectile.source === 'soldier' ? 1 : 1.4);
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

  private drawSkillEffects(time: number): void {
    const graphics = this.effectArt.clear();
    for (const flash of this.skillFlashes) {
      const progress = flash.ageMs / (SKILL_FLASH_MS[flash.kind] ?? 1);
      const alpha = 1 - progress;
      if (flash.kind === 'area') {
        // Rin's cloud storm: a white ring spreading over the strike zone ahead.
        graphics.lineStyle(4, 0xffffff, 0.8 * alpha).fillStyle(0xeaf3ff, 0.18 * alpha);
        const centreZ = flash.z + flash.rangeM / 2;
        this.groundEllipse(graphics, flash.x, centreZ, flash.halfWidthM * progress, (flash.rangeM / 2) * progress, 0.2, true);
        this.groundEllipse(graphics, flash.x, centreZ, flash.halfWidthM * progress, (flash.rangeM / 2) * progress, 0.2, false);
      } else if (flash.kind === 'pierce') {
        // Toa's phantom pierce: a violet beam down the lane.
        graphics.fillStyle(0xb066e0, 0.7 * alpha);
        const w = flash.halfWidthM;
        this.fillQuad(graphics, [
          this.project(flash.x - w, 0.9, flash.z + 1), this.project(flash.x - w, 0.9, flash.z + flash.rangeM),
          this.project(flash.x + w, 0.9, flash.z + flash.rangeM), this.project(flash.x + w, 0.9, flash.z + 1),
        ]);
      } else if (flash.kind === 'shockwave') {
        // Rang's bell shockwave: a golden ring rolling out from the squad.
        graphics.lineStyle(5, 0xf0c050, 0.9 * alpha);
        this.groundEllipse(graphics, flash.x, flash.z, flash.rangeM * progress, flash.rangeM * progress, 0.2, false);
      }
    }

    const radius = getFormationRadius(this.state.units) + 0.6;
    if (this.state.buffs.shieldMs > 0) {
      // Hiyori's blossom ward: a pink dome under the squad while it lasts.
      graphics.fillStyle(0xff9ccf, 0.25).lineStyle(2, 0xff9ccf, 0.6);
      this.groundEllipse(graphics, this.state.x, this.state.z + 0.2, radius, radius * 0.8 + 0.8, 0.05, true);
      this.groundEllipse(graphics, this.state.x, this.state.z + 0.2, radius, radius * 0.8 + 0.8, 0.05, false);
    }
    const notes = this.noteArt.clear();
    if (this.state.buffs.rapidMs > 0) {
      // Mary's encore: six notes circling over the squad's heads, on a layer above the sprites.
      notes.fillStyle(0x4f7f88, 1).lineStyle(2, 0xffffff, 1);
      for (let note = 0; note < 6; note += 1) {
        const angle = time / 400 + (note * Math.PI * 2) / 6;
        const point = this.project(this.state.x + 1.4 * Math.cos(angle), 2.4 + 0.2 * Math.sin(angle * 2), this.state.z + 0.8 * Math.sin(angle));
        if (!point) continue;
        const size = Math.max(3, 0.12 * point.scale);
        notes.fillCircle(point.x, point.y, size);
        notes.lineBetween(point.x + size, point.y, point.x + size, point.y - size * 2.2);
      }
    }
  }

  private drawDamageNumbers(): void {
    for (const floating of this.damageTexts) {
      const progress = floating.ageMs / DAMAGE_FLOAT_MS;
      const point = progress < 1 ? this.project(floating.x, floating.heightM + 0.8 * progress, floating.z) : null;
      if (!point) {
        floating.text.setVisible(false);
        continue;
      }
      floating.text.setFontSize(Math.round(clamp(point.scale * 0.5, 12, 32))).setPosition(point.x, point.y)
        .setAlpha(1 - progress).setVisible(true);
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
