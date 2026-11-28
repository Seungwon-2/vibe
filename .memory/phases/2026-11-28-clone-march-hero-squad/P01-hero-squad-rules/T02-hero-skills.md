# Task: T02 Hero Skills

## Status: done

## Goal
영웅마다 액티브 스킬 1개를 넣는다. 쿨다운이 차면 입력(`SquadInput.castSlots`)으로 발동하고, 시뮬레이션이 효과를 적용한다.
- 효과: 범위 피해, 관통, 충격파와 밀어내기, 접촉 무효 결계, 연사 2배
- 보스·상자·스킬 피해를 `damage` 이벤트로 내보낸다.
- HUD 스냅샷에 스킬 쿨다운 상태를 담는다.

P02의 스킬 카드와 피해 숫자는 이 이벤트와 스냅샷만 읽는다.

## Decision Summary
- D03(탭 발동, 쿨다운), D10-2(쿨다운 15~25초, 시작 시 절반 충전, 위력 레벨당 +8%, 캐릭터별 효과), D10-9(보스·상자·스킬 피해만 숫자 표시).
- 입력은 기존 `advanceSquad(state, delta, input)` 한 곳으로 받는다(결정성 유지). `castSlots`는 선택 필드라 기존 호출부가 깨지지 않는다.

## Implementation

### I01. 스킬 정의

- Related Files:
  - `src/game/squad/squadSkills.ts` :: `SquadSkillId`, `SquadSkillKind`, `SquadSkillDefinition`, `SQUAD_SKILLS`, `getSquadSkill`, `skillLevelMultiplier`; new

#### Details
- ```typescript
  export type SquadSkillId = 'rin-cloud-storm' | 'toa-phantom-pierce' | 'rang-bell-shockwave' | 'hiyori-blossom-ward' | 'mary-encore';
  export type SquadSkillKind = 'area' | 'pierce' | 'shockwave' | 'shield' | 'rapid';
  export type SquadSkillDefinition = Readonly<{
    id: SquadSkillId; name: string; description: string; kind: SquadSkillKind; cooldownMs: number;
    power: number; rangeM: number; halfWidthM: number; bossMultiplier: number; durationMs: number; pushBackM: number;
  }>;
  export const SQUAD_SKILLS: Readonly<Record<CharacterId, SquadSkillDefinition>>;
  export function getSquadSkill(characterId: CharacterId): SquadSkillDefinition;
  export function skillLevelMultiplier(level: number): number; // 1 + 0.08 * (level - 1)
  ```
- 값(지정하지 않은 숫자 필드는 0, `bossMultiplier`는 1):
  | characterId | id | name | description | kind | cooldownMs | power | rangeM | halfWidthM | bossMultiplier | durationMs | pushBackM |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | player-default | rin-cloud-storm | 구름 폭풍 | 앞쪽 넓은 범위의 적에게 피해 | area | 20000 | 40 | 25 | 4 | 5 | 0 | 0 |
  | goth-student | toa-phantom-pierce | 유령 일점사 | 부대 앞 직선의 적을 모두 꿰뚫음 | pierce | 15000 | 60 | 40 | 0.8 | 5 | 0 | 0 |
  | cogane-rang | rang-bell-shockwave | 방울 충격파 | 가까운 적에게 피해를 주고 뒤로 밀어냄 | shockwave | 18000 | 30 | 12 | 5 | 5 | 0 | 8 |
  | hanayo-hiyori | hiyori-blossom-ward | 벚꽃 결계 | 5초 동안 적과 부딪혀도 병사가 줄지 않음 | shield | 25000 | 0 | 0 | 0 | 1 | 5000 | 0 |
  | tokino-mary | mary-encore | 음표 응원 | 6초 동안 부대 연사 속도 2배 | rapid | 22000 | 0 | 0 | 0 | 1 | 6000 | 0 |

### I02. 상태·입력·이벤트 확장

- Related Files:
  - `src/game/squad/squadTypes.ts` :: `SquadHeroState`, `SquadState`, `SquadInput`, `SquadEvent`, `SquadHudSnapshot`; modify

#### Details
- `SquadHeroState`에 `skillReadyInMs: number`를 추가한다. 초기값은 `Math.round(cooldownMs / 2)`.
- `SquadState`에 `buffs: { shieldMs: number; rapidMs: number }`를 추가한다(초기 0).
- `SquadInput`에 `castSlots?: readonly SquadHeroSlot[]`를 추가한다.
- `SquadEvent`에 아래 두 종류를 추가한다.
  ```typescript
  | { type: 'skill-cast'; slot: SquadHeroSlot; characterId: CharacterId; skillId: SquadSkillId }
  | { type: 'damage'; targetId: string; kind: 'enemy' | 'crate' | 'boss'; amount: number; x: number; z: number; source: 'shot' | 'skill' }
  ```
- `SquadHudSnapshot`에 아래를 추가한다.
  ```typescript
  skills: readonly Readonly<{ slot: SquadHeroSlot; characterId: CharacterId; skillId: SquadSkillId; readyInMs: number; cooldownMs: number }>[]
  ```

### I03. 시뮬레이션 적용

- Related Files:
  - `src/game/squad/squadSimulation.ts` :: `createSquadState`, `advanceSquad`, `castSkill`(내부), `damageEnemy`/`damageCrate`/`damageBoss`(내부 헬퍼로 추출), `stepSquad`, `fireVolley`, `getSquadHudSnapshot`; modify

#### Details
- **피해 헬퍼 추출**: 투사체와 스킬이 같은 규칙을 쓰도록 아래 헬퍼를 만든다. 동작은 기존 투사체 처리와 같다.
  - `damageEnemy(state, enemy, amount, source, events)`: 처치 시 `enemy-defeated` 이벤트. `source === 'skill'`일 때만 `damage` 이벤트를 낸다(일반 적 사격 피해는 숫자를 표시하지 않음).
  - `damageCrate(state, crate, amount, source, events)`: 상자 배율 적용, 파괴·강화 처리, 항상 `damage` 이벤트.
  - `damageBoss(state, boss, amount, source, events): boolean`: 보스 배율 적용, 항상 `damage` 이벤트. 최종 보스 처치로 승리하면 true.
  - 이벤트의 `amount`에는 실제 적용한 피해를 넣는다(배율 반영 후). `x`·`z`는 대상 위치이고 보스는 `x: 0`.
- **발동** (`advanceSquad`에서 sub-step 루프 전에 1회):
  - `phase === 'running'`이면 `castSlots`를 중복 제거한 순서대로 `castSkill(state, slot, events)`를 호출한다.
  - `castSkill`: `skillReadyInMs > 0`이면 아무것도 하지 않는다. 아니면 효과를 적용하고, `skillReadyInMs = cooldownMs`, `skill-cast` 이벤트를 낸다.
  - 레벨 배율은 `L = skillLevelMultiplier(hero.level)`이다. 효과 범위는 `0 < 대상.z - state.z <= rangeM`, `|대상.x - state.x| <= halfWidthM`(보스는 x 조건 없음)이다.
  - area·pierce: 범위 안 alive 적마다 `power*L`, 상자마다 `power*L`, 보스마다 `power*L*bossMultiplier`
  - shockwave: area와 같이 피해를 준 뒤, 살아남은 대상 적은 `z += pushBackM`(상자·보스는 밀지 않음)
  - shield: `buffs.shieldMs = durationMs`
  - rapid: `buffs.rapidMs = durationMs`
  - 스킬 피해로 최종 보스가 쓰러지면 승리 처리 후 즉시 반환한다.
- **매 sub-step**:
  - 영웅마다 `skillReadyInMs = Math.max(0, skillReadyInMs - dtMs)`
  - `buffs.shieldMs`, `buffs.rapidMs`를 같은 방식으로 감소
- **결계**: 적 접촉에서 `buffs.shieldMs > 0`이면 막힌 것으로 처리한다(`guarded: true`, 병사 감소 없음). `contactCount`는 기존처럼 증가한다.
- **연사**: 병사 일제사격 간격과 영웅 사격 간격에 `buffs.rapidMs > 0 ? 0.5 : 1`을 곱한다.
- **투사체 피해 이벤트**: 상자·보스 적중은 위 헬퍼로 `damage(source:'shot')`를 낸다.
- `getSquadHudSnapshot`: `skills = heroes.map((hero, slot) => ({ slot, characterId, skillId: getSquadSkill(id).id, readyInMs: Math.ceil(hero.skillReadyInMs), cooldownMs }))`

### I04. 테스트

- Related Files:
  - `src/game/squad/squadSkills.test.ts`; new
  - `src/game/squad/squadSimulation.test.ts`; modify

#### Details
- squadSkills:
  - 5명 모두 정의가 있다.
  - 쿨다운은 15000~25000이다.
  - `skillLevelMultiplier(1) === 1`, `(10) ≈ 1.72`
- simulation(헬퍼 `castInput = (slot) => ({ axis: 0, targetX: null, castSlots: [slot] })`):
  1. 시작 시 `readyInMs = cooldown/2`. 그 전에 발동하면 `skill-cast` 없음, 쿨다운 경과 후 발동하면 1개, 발동 직후 `readyInMs = cooldown`.
  2. area(Rin): 범위 안(z+10, x 0) 적 hp 30은 처치, 범위 밖(z+40) 적은 유지. `damage(source:'skill', kind:'enemy')` 이벤트.
  3. pierce(Toa): x 0.5 적은 맞고 x 2 적은 안 맞는다. z 35 적도 맞는다.
  4. shockwave(Rang): 살아남은 적의 z가 8 증가한다.
  5. shield(Hiyori): 발동 후 4초 안의 접촉은 `guarded: true`이고 병사가 줄지 않는다. 6초 뒤 접촉은 감소한다.
  6. rapid(Mary): 발동 후 2초 동안의 `volley` 수가 발동하지 않은 경우의 약 2배다(±1).
  7. 보스 스킬 피해는 `power*L*bossMultiplier*passive.bossDamageMultiplier`와 같다(Rang 편성 시 1.1배 포함).
  8. 사격으로 보스·상자를 맞히면 `damage(source:'shot')` 이벤트가 생긴다. 일반 적 사격 피해는 `damage` 이벤트가 없다.
  9. 일시정지·ready 상태에서 `castSlots`는 무시된다.
  10. `getSquadHudSnapshot().skills` 길이 3, 슬롯 순서, `readyInMs` 정수.
- 밸런스 봇: greedy 봇이 준비된 모든 슬롯을 매 프레임 `castSlots`로 보내게 바꾼다(worst 봇은 발동하지 않음). 기존 밸런스 테스트가 실패하면 스킬 표 수치만 조정하고 Progress에 기록한다.

## Acceptance Criteria
- [ ] 스킬 5종이 쿨다운·레벨 배율에 맞게 동작하고, 결계·연사 버프가 시간 만료된다.
- [ ] 보스·상자·스킬 피해 이벤트와 HUD 스킬 상태가 제공된다.
- [ ] 기존 규칙 테스트와 밸런스 테스트가 통과한다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm test && npm run typecheck && npm run lint` — 성공

## Commit Message
```text
feat(squad): add tap-cast hero skills with damage events

Plan: 2026-11-28-clone-march-hero-squad
Phase: P01-hero-squad-rules
Task: T02-hero-skills

- Define five prop-themed skills with cooldowns and level scaling
- Apply area, pierce, shockwave, shield and rapid-fire effects through SquadInput.castSlots
- Emit damage events for bosses, crates and skills and expose skill cooldowns on the HUD
```

## Progress
- [x] 구현 완료 (2026-11-28)
- [x] 검증 통과
  - `npx vitest run src/game/squad`: 8 files, 77 tests 통과(스킬 12개 케이스 포함). greedy 봇이 매 프레임 `castSlots: [0, 1, 2]`를 보내도록 바꾼 뒤에도 밸런스 3종이 통과해, 스킬 표 수치는 바꾸지 않았다.
  - `npm test`: 73 files, 471 tests 통과. `npm run typecheck`, `npm run lint` 성공.
- 청사진과 다르게 한 점:
  - `skill-cast` 이벤트를 효과(피해 이벤트)보다 먼저 낸다. 이벤트 순서가 "발동 → 피해"로 읽히고, P02 렌더러가 효과 그림을 먼저 만들 수 있다.
  - `moveProjectiles`의 `passive` 인자를 없애고 `state.passive`를 직접 읽는다. 피해 헬퍼 3개가 상태에서 배율을 읽기 때문이다.
  - 피해 이벤트의 `amount`는 배율을 반영한 실제 감소량이고, 남은 HP로 자르지 않는다(초과 피해 포함).
  - `SquadRunScreen.test.tsx`의 HUD fixture에 `skills: []`를 넣었다. `SquadHudSnapshot`에 필수 필드가 늘어 typecheck를 통과시키기 위해서다. 실제 카드 테스트는 P02-T02에서 추가한다.
- commit: see this task's commit in Git history
