# Task: T01 Hero Renderer

## Status: done

## Goal
`SquadScene`이 영웅 3명 부대를 그리게 한다.
- 앞줄 영웅 3명(크게, 이름표)과 세 영웅 분신이 섞인 병사
- 영웅별 소품 탄환
- 스킬 발동 효과(구름 폭풍·일점사 빔·충격파·결계·응원)와 떠오르는 피해 숫자
- 스킬 입력을 입력 브리지로 받는다.

P02-T02의 스킬 카드는 브리지 `requestCast`만 호출하면 된다.

## Decision Summary
- D02, D10-9(보스·상자·스킬 피해만 0.25초 합산 숫자), D10-11(영웅 앞줄 크게·이름표, 병사 혼합, 최대 80개).
- P01-T01의 임시 표현(리더 1명의 텍스처로 전원 표시)을 이 Task에서 대체한다.

## Implementation

### I01. 입력 브리지 확장

- Related Files:
  - `src/game/squad/SquadInput.ts` :: `SquadInputBridge.requestCast`, `read`; modify

#### Details
- `requestCast(slot: SquadHeroSlot): void`는 슬롯을 내부 Set에 추가한다.
- `read()`는 `castSlots: [...set]`(비어 있으면 생략)을 포함해 반환하고 Set을 비운다. 한 번 읽으면 소모된다.
- `clear()`는 Set도 비운다.

### I02. 에셋·이름

- Related Files:
  - `src/game/squad/squadAssets.ts` :: `SQUAD_HERO_SHORT_NAMES`; modify(추가)

#### Details
- `SQUAD_HERO_SHORT_NAMES: Readonly<Record<CharacterId, string>> = { 'player-default': '린', 'goth-student': '토아', 'cogane-rang': '랑', 'hanayo-hiyori': '히요리', 'tokino-mary': '메리' }`
  - `CharacterSelect`의 `COMPACT_NAMES`와 같은 값이지만, 팀원 파일을 import하지 않도록 따로 둔다.

### I03. 씬 렌더링

- Related Files:
  - `src/game/squad/SquadScene.ts` :: `preload`, `create`, `drawSquad`, `drawProjectiles`, `drawSkillEffects`(new), `drawDamageNumbers`(new), `handleEvents`; modify
  - `src/game/squad/squadFormation.ts` :: `HERO_OFFSETS`; read-only

#### Details
- **preload**: `setup.heroes` 3명의 뒷모습 프레임(51장)과 `CHARACTERS` 5명의 그림자 텍스처를 불러온다. 임시 `this.characterId`는 제거한다.
- **create**: 영웅마다 `${id}:squad:back-run`·`back-attack` 애니메이션을 만든다.
  - 풀(pool): 영웅 Sprite 3개, 이름표 Text 3개, 병사 Sprite 77개(`SQUAD_CONFIG.drawnUnitCap - 3`), 피해 숫자 Text 24개
  - Graphics: 효과용 `effectArt`(depth 9550)
- **영웅 그리기**: 슬롯 i는 `(state.x + HERO_OFFSETS[i].dx, 0, state.z + HERO_OFFSETS[i].dz)`에 그린다.
  - 크기: `scale = UNIT_HEIGHT_M * 1.3 * p.scale / FRAME_CONTENT_PX`
  - 애니메이션: running이면 `firing ? back-attack : back-run`, 아니면 `back-idle` 정지
  - 이름표: 높이 1.9m에 `SQUAD_HERO_SHORT_NAMES[id]`. 글자 크기 `clamp(p.scale*0.32, 10, 18)`, 바탕 없이 흰 글자와 어두운 외곽선, depth는 영웅 depth+1.
- **병사 그리기**: `getFormationOffsets(state.units).slice(0, 77)`
  - i번째 병사는 `heroes[i % 3]`의 텍스처·애니메이션을 쓴다(`startFrame: i % 8`).
  - 크기는 기존 `UNIT_HEIGHT_M` 그대로다. 기존 리더 확대(×1.25)는 없앤다(영웅이 리더 역할).
  - 부대 숫자(`state.units`, 병사 수)는 가운데 영웅 위 2.3m에 표시한다.
- **탄환**: `source === 'soldier'`면 `SQUAD_PROJECTILE_STYLES[heroes[p.id % 3].characterId]`, 영웅 탄이면 `heroes[source]`의 스타일을 쓴다. 영웅 탄 반지름은 ×1.4.
- **스킬 효과** (`skill-cast` 이벤트로 `{ kind, slot, ageMs: 0 }`를 추가하고, `drawSkillEffects`가 매 프레임 그림):
  - area(400ms): 부대 앞 z+12.5, x=state.x를 중심으로 흰 타원 링. 반지름이 0에서 halfWidth 4m로 커지며 alpha 0.8→0.
  - pierce(300ms): 해당 영웅 위치에서 z+40까지 폭 0.8m 보라 띠(0xb066e0, alpha 0.7→0)
  - shockwave(400ms): 부대 중심에서 반지름 0→12m 황금 링(0xf0c050)
  - shield(지속): `state.buffs.shieldMs > 0`이면 부대 주변 분홍 반투명 타원(0xff9ccf, alpha 0.25, 반지름 = formationRadius + 0.6m)
  - rapid(지속): `state.buffs.rapidMs > 0`이면 부대 위 1.5m 높이에 음표 모양 작은 원 6개가 회전(0x4f7f88)
- **피해 숫자**:
  - `damage` 이벤트를 `targetId` 기준으로 250ms 동안 합산한다(`Map<targetId, { amount, x, z, source, kind, firstMs }>`).
  - 250ms가 지난 항목은 풀 Text로 띄운다. 높이 1.6m(보스는 4.4m)에서 시작해 700ms 동안 0.8m 위로 이동, alpha 1→0. 글자 크기 `clamp(scale*0.5, 12, 32)`, 텍스트 `Math.round(amount)`.
  - 색: `source === 'skill'`이면 `#ffd84d`, 그 외 흰색
  - 풀이 모자라면 가장 오래된 숫자를 재사용한다.
- **입력**: 씬은 기존처럼 `advanceSquad(state, delta, bridge.read())`를 호출한다(`castSlots`가 자동 포함). 키보드 1·2·3은 P02-T02의 React 화면에서 처리한다(씬에서는 처리하지 않음).

### I04. 테스트

- Related Files:
  - `src/game/squad/SquadInput.test.ts`; modify
  - `src/game/squad/squadAssets.test.ts`; modify

#### Details
- SquadInput:
  - `requestCast(1)`, `requestCast(1)`, `requestCast(2)` 후 `read().castSlots`가 `[1, 2]`이고, 다음 `read()`에는 없다.
  - `clear()` 후에도 없다.
- squadAssets: `SQUAD_HERO_SHORT_NAMES` 5명 모두 비어 있지 않다.
- 씬 렌더링은 P02-T04 브라우저 점검에서 확인한다.

## Acceptance Criteria
- [ ] 영웅 3명이 앞줄에 이름표와 함께, 병사가 세 영웅 분신으로 섞여 그려진다.
- [ ] 스킬 효과 5종과 피해 숫자가 표시된다(P02-T04 브라우저 점검).
- [ ] 입력 브리지 테스트가 통과하고 build가 성공한다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm run typecheck && npm run lint && npm run build` — 성공

## Commit Message
```text
feat(squad): render the hero front row, skill effects and damage numbers

Plan: 2026-11-28-clone-march-hero-squad
Phase: P02-hero-squad-client
Task: T01-hero-renderer

- Draw three named heroes ahead of soldiers that mix the heroes' clones
- Colour shots per hero and add area, beam, shockwave, ward and encore effects
- Float aggregated boss, crate and skill damage and accept skill casts through the input bridge
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `npx vitest run src/game/squad`: 10 files, 101 tests 통과(입력 브리지 cast, 이름표 테스트 추가)
  - typecheck, lint, build 성공
  - 화면 표현(영웅 앞줄·효과·피해 숫자)은 P02-T04 브라우저 점검에서 확인한다.
- 청사진과 다르게 한 점:
  - 부대 숫자 높이를 2.3m에서 2.5m로 올렸다. 가운데 영웅 이름표(1.9m)와 글자가 겹치지 않게 하기 위해서다. P02-T04에서 눈으로 다시 확인한다.
  - 스킬 효과는 발동 순간 부대 위치(x, z)에 고정해 그린다. 400ms 동안 부대가 4m 전진해도 효과가 실제 판정 위치에 남는다.
    - area 링은 판정 범위 전체(가로 halfWidth 4m × 세로 range 25m)를 덮는 지면 타원으로 커진다.
    - pierce 띠는 시뮬레이션 판정과 같은 부대 중심 x에 그린다.
  - 같은 대상의 피해를 합칠 때 스킬 피해가 하나라도 섞이면 노랑으로 표시한다.
  - 기존 리더 확대(`LEADER_SCALE`)와 `characterId`·`idleTexture` 임시 필드를 지웠다.
- commit: see this task's commit in Git history
