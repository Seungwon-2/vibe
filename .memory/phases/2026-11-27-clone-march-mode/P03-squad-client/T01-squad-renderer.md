# Task: T01 Squad Renderer

## Status: done

## Goal
P02 시뮬레이션 상태를 세로 540×960 Phaser 캔버스에 유사 3D 원근으로 그린다. 대상은 도로와 구간 배경, 게이트·상자·그림자 적·보스, 뒷모습 분신 부대와 머리 위 숫자, 캐릭터별 탄환, 부대원 소멸 연기다. 드래그·키보드 입력과 React 래퍼 `SquadGame`도 이 Task에서 만든다. P03-T02 화면이 이 컴포넌트 하나만 올리면 게임이 돌아가게 하는 것이 목표다.

## Decision Summary
- D15: Phaser 3 유지, 새 의존성 없음. 투영 수학은 순수 함수(`squadProjection.ts`)로 분리해 테스트한다. 시뮬레이션은 P02 코드를 그대로 호출한다.
- 그림: 부대는 P01 뒷모습 프레임, 적·보스는 기존 `public/assets/character/selector-art/roster/<id>-full.webp`에 `setTint`로 어둡게 칠한 그림자(D11). 도로·게이트·상자·탄환·연기는 Graphics로 코드 드로잉(D16-3).
- 카메라는 도로 중앙에 고정한다(부대 x를 따라가지 않음). 그래서 좌우 이동이 화면에 그대로 보인다.

## Implementation

### I01. 투영

- Related Files:
  - `src/game/squad/squadProjection.ts` :: `SQUAD_VIEWPORT`, `SQUAD_CAMERA`, `ProjectedPoint`, `projectSquadPoint`, `screenXToWorldX`, `pixelsPerMeterAtSquad`; new

#### Details
- ```typescript
  export const SQUAD_VIEWPORT = Object.freeze({ width: 540, height: 960 });
  export const SQUAD_CAMERA = Object.freeze({ heightM: 9, backM: 12, focalPx: 600, horizonY: 250, nearM: 1, farM: 100 }); // P03-T04에서 10/589→12/600, cameraX 추종 0.7 추가
  export type ProjectedPoint = Readonly<{ x: number; y: number; scale: number; depth: number }>;
  export function projectSquadPoint(worldX: number, heightM: number, worldZ: number, squadZ: number): ProjectedPoint | null;
  export function pixelsPerMeterAtSquad(): number;   // focalPx / backM = 58.9
  export function screenXToWorldX(screenX: number): number;   // (screenX - width/2) / pixelsPerMeterAtSquad()
  ```
- `projectSquadPoint`: `depth = worldZ - (squadZ - backM)`. `depth < nearM || depth > farM`이면 `null`. `scale = focalPx / depth`, `x = width / 2 + worldX * scale`, `y = horizonY + (SQUAD_CAMERA.heightM - heightM) * scale`.
- 검증 기준값: 부대 위치(0, 0, squadZ) → `{ x: 270, y: 780.1, scale: 58.9, depth: 10 }`.

### I02. 에셋 매핑과 탄환·배경 스타일

- Related Files:
  - `src/game/squad/squadAssets.ts` :: `SquadBackAnimation`, `getSquadBackFrames`, `getSquadShadowTexture`, `SQUAD_PROJECTILE_STYLES`, `SQUAD_SECTION_STYLES`; new
  - `src/game/characters/characterTypes.ts` :: `CharacterFrameRef`, `CharacterId`; read-only
  - `src/game/visuals/runnerBiomes.ts` :: `getBiomeById(biomeId).palette`(`sky`, `far`, `middle`, `ground`, `accent`, `groundTop`); read-only

#### Details
- ```typescript
  export type SquadBackAnimation = 'back-run' | 'back-attack' | 'back-idle';
  export function getSquadBackFrames(characterId: CharacterId): Readonly<Record<SquadBackAnimation, readonly CharacterFrameRef[]>>;
  export function getSquadShadowTexture(characterId: CharacterId): CharacterFrameRef;
  export type SquadProjectileStyle = Readonly<{ kind: 'cloud' | 'pellet' | 'bell' | 'flame' | 'note'; color: number; accent: number }>;
  export const SQUAD_PROJECTILE_STYLES: Readonly<Record<CharacterId, SquadProjectileStyle>>;
  export type SquadSectionStyle = Readonly<{ road: number; roadEdge: number; lane: number; rail: number }>;
  export const SQUAD_SECTION_STYLES: Readonly<Record<SquadSectionIndex, SquadSectionStyle>>;
  ```
- 프레임: 개수 `back-run` 8, `back-attack` 8, `back-idle` 1. `textureKey = \`${characterId}:squad:${animation}:${n}\``(n은 1부터), `url = \`/assets/character/squad/${characterId}/${animation}-${NN}.webp\``(NN 2자리).
- 그림자: `{ textureKey: \`${characterId}:squad:shadow\`, url: \`/assets/character/selector-art/roster/${characterId}-full.webp\` }`
- 탄환 스타일:
  | id | kind | color | accent |
  | --- | --- | --- | --- |
  | player-default | cloud | 0xeaf3ff | 0x6b9be0 |
  | goth-student | pellet | 0xb066e0 | 0x513661 |
  | cogane-rang | bell | 0xf0c050 | 0x8a5a20 |
  | hanayo-hiyori | flame | 0xff9ccf | 0xffffff |
  | tokino-mary | note | 0x4f7f88 | 0xffffff |
- 구간 스타일: 1 `{ road: 0x7d7f95, roadEdge: 0xf1e7f1, lane: 0xfff6ee, rail: 0xffc58f }`, 2 `{ road: 0x6f8a7f, roadEdge: 0xe6efe6, lane: 0xf4f7ed, rail: 0xf1d98e }`, 3 `{ road: 0xa9bcd6, roadEdge: 0xf7fbff, lane: 0xffffff, rail: 0xffe8a8 }`. 하늘·땅 색은 `getBiomeById(getSquadSection(section).biomeId).palette`의 `sky`, `far`, `ground`를 쓴다.

### I03. 입력 브리지

- Related Files:
  - `src/game/squad/SquadInput.ts` :: `SquadInputBridge`; new

#### Details
- ```typescript
  export class SquadInputBridge {
    setAxisKey(side: 'left' | 'right', down: boolean): void;
    beginDrag(screenX: number, squadX: number): void;
    moveDrag(screenX: number): void;
    endDrag(): void;
    read(): SquadInput;      // { axis, targetX }
    clear(): void;           // releases keys and drag
  }
  export const SQUAD_DRAG_GAIN = 1.2;
  ```
- `read()`: `axis = (right ? 1 : 0) - (left ? 1 : 0)`. 드래그 중이면 `targetX = startSquadX + (currentScreenX - startScreenX) / pixelsPerMeterAtSquad() * SQUAD_DRAG_GAIN`, 아니면 `null`. 상대 드래그라서 손가락이 부대를 가리지 않는다.

### I04. Phaser 씬

- Related Files:
  - `src/game/squad/SquadScene.ts` :: `SquadScene extends Phaser.Scene`(key `'SquadScene'`), `SquadSceneCallbacks`; new
  - `src/game/squad/createSquadGameConfig.ts` :: `createSquadGameConfig`; new
  - `src/game/runner/RunnerScene.ts` :: registry 콜백, 로드 오류 처리, 창 키 리스너 정리 패턴 참고; read-only
  - `src/game/runner/createRunnerGameConfig.ts` :: `preBoot` registry 패턴 참고; read-only

#### Details
- **Signatures & Types**:
  ```typescript
  export type SquadSceneCallbacks = {
    onHud(snapshot: SquadHudSnapshot): void;
    onEvent(event: SquadEvent): void;
    onCountdown(value: 0 | 1 | 2 | 3): void;
    onFinished(result: SquadResult): void;
    onError(error: Error): void;
  };
  export class SquadScene extends Phaser.Scene {
    constructor();                       // super({ key: 'SquadScene' })
    preload(): void;
    create(): void;
    update(time: number, deltaMs: number): void;
    setPaused(paused: boolean): void;
  }
  export function createSquadGameConfig(parent: HTMLElement, characterId: CharacterId,
    inputBridge: SquadInputBridge, callbacks: SquadSceneCallbacks, paused: boolean): Phaser.Types.Core.GameConfig;
  ```
- `createSquadGameConfig`: `{ type: Phaser.AUTO, parent, width: 540, height: 960, backgroundColor: '#1b2340', antialias: true, pixelArt: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: [SquadScene], callbacks: { preBoot: (game) => registry.set(...) } }`. registry 키는 `squadCharacterId`, `squadInputBridge`, `squadCallbacks`, `paused`이다. 물리 엔진은 쓰지 않는다.
- **preload**: 선택 캐릭터의 back 프레임 17장과 `getEnemyRoster(characterId)` 4명의 그림자 텍스처를 `this.load.image(key, url)`로 불러온다. `FILE_LOAD_ERROR`가 나면 `onError(new Error(\`게임 그림을 불러오지 못했습니다: ${file.key}\`))`.
- **create**:
  1. `this.state = createSquadState(characterId)`.
  2. 애니메이션 `${id}:squad:back-run`, `${id}:squad:back-attack`을 만든다(각 8프레임, `frameRate: 12`, `repeat: -1`). 이미 있으면 건너뛴다.
  3. 레이어(depth):
     - 배경 Graphics `scenery`: 0
     - 월드 오브젝트: `10000 - depth * 10`(가까울수록 위)
     - 탄환 Graphics `projectileArt`: 9500
     - 연기 Graphics `puffArt`: 9600
     - 부대 숫자 Text: 9800
  4. 풀(pool):
     - 부대 Sprite 80개(`origin(0.5, 1)`, 처음엔 `setVisible(false)`)
     - 적 Image 80개
     - 게이트 Graphics 4개 + 라벨 Text 8개
     - 상자 Graphics 4개 + Text 8개(HP와 보상)
     - 보스 Image 1개 + 오라 Graphics 1개 + HP Text 1개
     - 풀이 모자라면 먼 것부터 그리지 않는다(가까운 것 우선).
  5. 입력:
     - `this.input.on('pointerdown', (p) => bridge.beginDrag(p.x, state.x))`
     - `'pointermove'`: `p.isDown`이면 `moveDrag(p.x)`
     - `'pointerup'`·`'pointerupoutside'`: `endDrag()`
     - `window` keydown/keyup: `ArrowLeft`/`KeyA` → left, `ArrowRight`/`KeyD` → right. 화살표는 `preventDefault()`, `event.repeat`는 무시한다.
     - `window` blur → `bridge.clear()`
     - `SHUTDOWN`/`DESTROY` 때 모든 window 리스너를 제거한다.
  6. 카운트다운: `countdownRemainingMs = 3000`. `onCountdown(3)`. `registry.get('paused')`가 true면 `setPaused(true)`.
- **update(time, delta)**:
  1. 카운트다운 중이면 `RunnerScene.update`와 같은 방식으로 3→2→1→0을 `onCountdown`으로 보낸다. 0이 되면 `bridge.clear()`, `startSquadRun(state)`. 그동안에도 장면은 그린다(부대는 `back-idle` 첫 프레임).
  2. 진행 중: `events = advanceSquad(state, delta, bridge.read())`. 이벤트를 하나씩 `onEvent`로 보내고, `units-lost`(count>0)마다 연기 퍼프를 추가한다(아래 9). `finished`를 받으면 `bridge.clear()` 후 `this.time.delayedCall(1200, ...)`로 `onFinished(createSquadResult(state, new Date()))`를 **한 번만** 호출한다(`finishScheduled` 플래그).
  3. HUD: `getSquadHudSnapshot(state)`를 직전 값과 비교해서 `units`·`section`·`phase`·`upgrades`·`boss?.hp`가 바뀌었거나 마지막 발행 후 250ms가 지났으면 `onHud`를 호출한다.
  4. `render(time)`.
- **render** (매 프레임 `scenery`, `projectileArt`, `puffArt`를 `clear()` 후 다시 그림):
  1. 하늘: `fillGradientStyle(sky, sky, far, far)`로 y 0~horizonY+40 사각형. 땅: `palette.ground`로 horizonY 아래 전체.
  2. 도로: z = squadZ−8부터 squadZ+100까지 4m 간격으로 왼쪽(−5)과 오른쪽(+5) 가장자리를 투영해서 다각형으로 채운다(`style.road`). 가장자리 띠 0.25m는 `roadEdge`.
  3. 중앙 점선: z를 6m 격자에 맞춰(`Math.floor(squadZ / 6) * 6`부터) 길이 3m, 폭 0.18m 사다리꼴을 `lane` 색, alpha 0.85로 그린다. 부대가 전진하면 점선이 흘러간다.
  4. 난간: x = ±5.4에 4m 간격 기둥(높이 1m, 폭 0.15m)과 기둥 꼭대기를 잇는 선을 `rail` 색으로 그린다.
  5. 게이트(미통과, 투영 가능): 면마다 x 범위(left −5~0, right 0~5)와 높이 0~2.2m의 사각형을 그린다. 색은 `add > 0` 또는 `multiply`면 0x3d8bff, `add < 0`면 0xff4d5e, `add === 0`면 0x9aa3b5이고 alpha 0.55, 테두리는 흰색 2px다. 라벨 텍스트는 add면 `+20`/`−16`(마이너스는 U+2212), multiply면 `×2`다. 글자 크기 `clamp(scale * 0.9, 12, 64)`px, 흰색, 두께 4 어두운 외곽선(`#1b2340`), 위치는 면 중앙 높이 1.3m.
  6. 상자(미파괴·미통과): 폭 2.4m, 높이 1.6m 상자를 0xa8743a로 칠하고 0xf3c66b 테두리를 두른다. HP 텍스트 `Math.ceil(hp)`를 가운데에 두고, 보상 라벨을 위에 둔다(`fireRate` → `연사↑`, `damage` → `공격↑`, `multishot` → `발사↑`).
  7. 적: 그림자 텍스처, `setTint(0x2c2440)`. 키 1.2m → `displayHeight = 1.2 * scale`, 폭은 텍스처 비율을 유지한다. `y += Math.sin((time + indexSeed * 97) / 120) * 0.06 * scale`(통통 튐). depth는 투영 depth로 정한다.
  8. 보스(가장 가까운 미처치·미정산 보스 1체): 키 mid 3.6m / final 4.2m. tint는 mid 0x3b2a5c, final 0x2a1030이다. final은 뒤에 반지름 2.4m 빨간 원(0xff3355, alpha 0.25)을 그린다. 머리 위 HP 텍스트 `Math.ceil(hp)`는 글자 크기 `clamp(scale * 1.2, 16, 72)`이다.
  9. 부대: `offsets = getFormationOffsets(state.units)`. i번째를 (x+dx, 0, z+dz)로 투영한다. `displayHeight = 1.2 * scale`(리더 i=0은 ×1.25). 애니메이션은 `state.firing ? back-attack : back-run`이고, 바뀔 때만 `play({ key, startFrame: i % 8 })`한다. 카운트다운·종료 후에는 `back-idle` 정지 프레임이다. 쓰지 않는 풀 Sprite는 숨긴다.
  10. 부대 숫자: 리더 위치 높이 1.9m에 `${units}`, 크기 `clamp(scale * 0.7, 18, 48)`, 흰색 굵게, 외곽선.
  11. 탄환: `SQUAD_PROJECTILE_STYLES[characterId]`, 크기 `r = Math.max(3, 0.18 * scale)`.
      - cloud: 흰 원 3개를 겹치고 accent 외곽선
      - pellet: 원과 accent 외곽선
      - bell: 원과 accent 두께 2 링
      - flame: 세로 타원(높이 1.6r)
      - note: 원(r)과 오른쪽 위로 2r 길이 줄기 선
  12. 연기 퍼프: `{ x, z, ageMs }` 배열. 추가할 때는 `units-lost` 직전 인원의 마지막 `min(count, 6)`개 formation offset 위치를 쓴다. 350ms 동안 반지름 0.2→0.6m, alpha 0.6→0, 색 0xffffff로 그리고 수명이 다하면 제거한다.
- **setPaused(paused)**: registry `paused`를 설정한다. `bridge.clear()`. 진행 중이면 `setSquadPaused(state, paused)`. `paused ? this.scene.pause() : this.scene.resume()`.

### I05. React 래퍼

- Related Files:
  - `src/game/squad/SquadGame.tsx` :: `SquadGameProps`, `SquadGame`; new
  - `src/game/runner/RunnerGame.tsx` :: 마운트/정리, callbacksRef, 오류 재시도 패턴 참고; read-only

#### Details
- ```typescript
  export type SquadGameProps = {
    characterId: CharacterId;
    inputBridge: SquadInputBridge;
    paused: boolean;
    onHud(snapshot: SquadHudSnapshot): void;
    onEvent(event: SquadEvent): void;
    onCountdown(value: 0 | 1 | 2 | 3): void;
    onFinished(result: SquadResult): void;
  };
  export function SquadGame(props: SquadGameProps): React.JSX.Element;
  ```
- 동작:
  - `useEffect([characterId, inputBridge, attempt])`: `new Phaser.Game(createSquadGameConfig(host, characterId, inputBridge, callbacks, initialPausedRef.current))`. 정리할 때 `inputBridge.clear()`, `game.destroy(true)`.
  - 콜백은 `callbacksRef`로 최신 값을 참조한다.
  - `useEffect([paused, attempt])`: registry `paused`를 설정한다. 부팅된 뒤 `game.scene.keys.SquadScene`이 `SquadScene`이면 `setPaused(paused)`.
  - `document` `visibilitychange`가 hidden이면 `scene.setPaused(true)`. 부모는 `onHud`의 phase `'paused'`로 알 수 있다.
- 마크업: `<div className="squad-game"><div ref={hostRef} className="squad-game__canvas" aria-label="분신 대행진 게임 화면" />{error && <div role="alert"><p>{error}</p><button type="button" onClick={retry}>다시 시도</button></div>}</div>`

### I06. 테스트

- Related Files:
  - `src/game/squad/squadProjection.test.ts`; new
  - `src/game/squad/squadAssets.test.ts`; new
  - `src/game/squad/SquadInput.test.ts`; new

#### Details
- projection: 부대 위치 기준값(I01); 더 먼 점은 scale과 y가 더 작다; depth < 1 또는 > 100이면 `null`; `screenXToWorldX(270 + 58.9) ≈ 1`; `projectSquadPoint(-5, 0, z, z)`와 `(5, 0, z, z)`의 x가 270 기준 대칭이다.
- assets: 5명 모두 run/attack 8개, idle 1개이고, textureKey가 전체에서 중복 없음; url 형식; `node:fs`의 `existsSync(path.join(process.cwd(), 'public', url))`로 85개 프레임과 5개 그림자 파일이 실제로 있다(P01 산출물 확인); 탄환·구간 스타일이 모든 키에 대해 정의되어 있다.
- input: 키 왼쪽 → axis −1, 양쪽 → 0; beginDrag(100, 1) 후 moveDrag(100 + 58.9) → targetX ≈ 1 + 1.2; endDrag → null; clear → axis 0, null.

## Acceptance Criteria
- [x] 투영·에셋·입력 테스트가 통과한다.
- [x] `npm run build`가 성공하고, 새 Phaser 코드가 `RunScreen`처럼 지연 로딩 청크에 포함될 수 있게 `src/game/squad/SquadGame.tsx`만 화면에서 import된다(T02/T03에서 lazy import).
- [x] 러너 코드(`src/game/runner/**`)는 수정하지 않았다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm run typecheck && npm run lint` — 오류 0
- `npm run build` — 성공(청크 크기 경고는 기존과 동일 수준 허용)
- 화면 연결 전이라 실제 플레이 확인은 P03-T04에서 한다.

## Commit Message
```text
feat(squad): add pseudo-3D portrait renderer and input bridge

Plan: 2026-11-27-clone-march-mode
Phase: P03-squad-client
Task: T01-squad-renderer

- Add perspective projection, squad asset mapping and projectile/section styles
- Add SquadScene drawing road, gates, crates, shadow enemies, bosses and the clone squad
- Add relative-drag and keyboard input bridge and the SquadGame React wrapper
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - 새 파일: `squadProjection.ts`, `squadAssets.ts`, `SquadInput.ts`, `SquadScene.ts`, `createSquadGameConfig.ts`, `SquadGame.tsx`와 테스트 3개(10 tests). squad 전체 7 files 50 tests 통과, typecheck·lint 0 오류, build 성공(메인 청크 `index-*.js` 610.41KB로 변화 없음).
  - 유닛 스프라이트 원점은 (0.5, 360/384)이다(프레임의 발 기준선). 키 1.2m는 프레임 안 최대 포즈 높이 336px에 대응한다(`FRAME_CONTENT_PX`).
  - 직선 도로의 가장자리는 투영 후에도 직선이라, 도로·가장자리 띠를 근·원 4점 사각형으로 그린다.
  - 실제 화면 렌더링은 화면 연결 후 P03-T04 브라우저 점검에서 확인한다.
