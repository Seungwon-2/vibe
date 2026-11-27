# Task: T02 Squad Simulation Engine

## Status: done

## Goal
`src/game/squad/squadSimulation.ts`에 분신 대행진의 모든 게임 규칙을 구현한다. 이동, 자동 사격, 게이트 숫자 상승과 통과, 적 접근·접촉, 보급 상자 강화, 보스 처치·정산, 구간 전환, 승패를 포함한다. 결정적 테스트와 두 밸런스 봇으로 검증해서, P03 렌더러는 그리기만 하면 되게 만든다.

## Decision Summary
- 상태는 성능을 위해 **제자리에서 변경(mutable)**한다(투사체·적이 수백 개라 프레임마다 새 객체를 만들지 않음). 렌더러와 React는 `getSquadHudSnapshot`으로 복사본만 받는다.
- 프레임 delta를 `maxStepMs`(1/60초) 이하의 고정 sub-step으로 나눠 결정성을 보장한다.
- 규칙 출처: D09–D14, D16(5~8번). 숫자는 `SQUAD_CONFIG`와 `SQUAD_COURSE`만 사용한다.

## Implementation

### I01. 공개 API

- Related Files:
  - `src/game/squad/squadSimulation.ts` :: `getEnemyRoster`, `createSquadState`, `startSquadRun`, `setSquadPaused`, `advanceSquad`, `getSquadHudSnapshot`, `createSquadResult`; new
  - `src/game/squad/squadTypes.ts`, `squadConfig.ts`, `squadPassives.ts`, `squadFormation.ts`, `squadCourse.ts` — T01 산출물; read-only
  - `src/game/characters/characterCatalog.ts` :: `CHARACTERS`(순서: player-default, goth-student, cogane-rang, hanayo-hiyori, tokino-mary); read-only

#### Details
- **Signatures & Types**:
  ```typescript
  export function getEnemyRoster(characterId: CharacterId): readonly CharacterId[];
  export function createSquadState(characterId: CharacterId, course: SquadCourse = SQUAD_COURSE): SquadState;
  export function startSquadRun(state: SquadState): void;                 // 'ready' → 'running'; otherwise no-op
  export function setSquadPaused(state: SquadState, paused: boolean): void; // running ↔ paused only
  export function advanceSquad(state: SquadState, deltaMs: number, input: SquadInput): SquadEvent[];
  export function getSquadHudSnapshot(state: SquadState): SquadHudSnapshot;
  export function createSquadResult(state: SquadState, finishedAt: Date): SquadResult;
  ```
- `getEnemyRoster`: `CHARACTERS.map((c) => c.id).filter((id) => id !== characterId)` → 길이 4.
- `createSquadState`:
  - `passive = getSquadPassive(characterId)`, `units = SQUAD_CONFIG.startUnits + passive.startUnitBonus`
  - `phase 'ready'`, `z 0`, `x 0`, `elapsedMs 0`, `section 1`, `upgrades { fireRate: 0, damage: 0, multishot: 0 }`, `firing false`, `fireCooldownMs 0`, `nextVolleyId 0`, `nextProjectileId 0`, `contactCount 0`, `enemiesDefeated 0`, `bossesDefeated 0`, `enemies []`, `projectiles []`
  - `gates`: course.gates → `{ id: \`gate-${z}\`, z, left: { ...left }, right: { ...right }, lastHitVolley: { left: -1, right: -1 }, passed: false, chosenSide: null }`. 객체를 **복사**해서 `SQUAD_COURSE`가 변하지 않게 한다.
  - `crates`: `{ id: \`crate-${z}\`, x, z, hp, maxHp: hp, reward, broken: false, passed: false }`
  - `bosses`: `{ id: \`boss-${z}\`, kind, z, hp, maxHp: hp, characterId: enemyRoster[rosterSlot], defeated: false, settled: false }`
  - `pendingWaves`: course.waves → `{ ...wave, id: \`wave-${z}\`, waveIndex: index }`
- `getSquadHudSnapshot`: `{ phase, units, elapsedMs, section, upgrades: { ...upgrades }, boss }`. `boss`는 `!defeated && !settled && b.z - state.z <= SQUAD_CONFIG.hudBossVisibleAheadM`를 만족하는 가장 가까운 보스의 `{ kind, hp: Math.max(0, Math.ceil(hp)), maxHp }`이고, 없으면 `null`이다.
- `createSquadResult`: `{ characterId, outcome: phase === 'victory' ? 'victory' : 'defeat', remainingUnits: units, elapsedMs: Math.round(elapsedMs), sectionReached: section, bossesDefeated, enemiesDefeated, finishedAtIso: finishedAt.toISOString() }`. `phase`가 victory/defeat가 아니면 `throw new Error('Squad run has not finished')`.

### I02. `advanceSquad`와 sub-step 규칙

#### Details
- **Execution Flow / Logic**:
  1. `if (state.phase !== 'running') return [];` 그리고 `deltaMs`가 유한한 양수가 아니면 `[]`를 반환한다.
  2. `remaining = Math.min(deltaMs, SQUAD_CONFIG.maxFrameDeltaMs)`. `while (remaining > 0 && state.phase === 'running') { const dt = Math.min(remaining, SQUAD_CONFIG.maxStepMs); stepSquad(state, dt, input, events); remaining -= dt; }`
  3. `stepSquad(state, dtMs, input, events)`는 export하지 않는 내부 함수다. 아래 순서를 그대로 지킨다. `dtS = dtMs / 1000`, `passive = getSquadPassive(state.characterId)`, `radius = getFormationRadius(state.units)`.
     1. **시간**: `elapsedMs += dtMs`.
     2. **좌우 이동**: `input.targetX !== null`이면 `target = clamp(targetX, -limit, limit)` 쪽으로 최대 `pointerLateralSpeedMps * dtS`만큼 이동한다. 아니면 `x += axis * keyboardLateralSpeedMps * dtS` 후 `[-squadXLimitM, squadXLimitM]`로 제한한다.
     3. **전진**: `z += forwardSpeedMps * dtS`.
     4. **구간**: `next = getSectionForZ(z)`. `next !== section`이면 갱신하고 `section-changed`를 발생시킨다.
     5. **웨이브 생성**: `while (pendingWaves[0] && pendingWaves[0].z <= z + waveSpawnAheadM)` 첫 웨이브를 꺼내 적을 만든다. `columns = Math.min(enemyColumns, count)`, `rows = Math.ceil(count / columns)`. 적 index k(0부터): `c = k % columns`, `r = Math.floor(k / columns)`, `x = wave.x + (c - (columns - 1) / 2) * enemyColumnSpacingM`, `z = wave.z + r * enemyRowSpacingM`, `hp = maxHp = wave.hp`, `characterId = enemyRoster[(wave.waveIndex + k) % 4]`, `id = \`${wave.id}-${k}\``, `alive = true`. x는 `[-roadHalfWidthM + 0.4, roadHalfWidthM - 0.4]`로 제한한다.
     6. **적 이동·접촉**(alive만): `e.z -= enemySpeedMps * dtS`. `e.z - z < enemySteerDistanceM`이면 `e.x`를 `state.x` 쪽으로 최대 `enemySteerSpeedMps * dtS` 이동한다.
        - 접촉: `e.z - z <= contactDistanceM && Math.abs(e.x - x) <= radius + contactLateralPaddingM`이면 `e.alive = false`, `contactCount += 1`, `guarded = passive.contactGuardEvery > 0 && contactCount % passive.contactGuardEvery === 0`. 막지 못했으면 `units = Math.max(0, units - 1)`. `units-lost { count: guarded ? 0 : 1, cause: 'enemy', guarded }`를 발생시킨다.
        - 그 외 `e.z < z - enemyPassBehindM`이면 `e.alive = false`(효과 없음).
     7. **사격 대상 판단**: `firing = hasTargetInRange(state)`. 아래 중 하나라도 `0 < target.z - z <= projectileRangeM`이면 true다.
        - alive 적
        - `!broken && !passed` 상자
        - `!passed`이면서 `add` 면이 하나 이상 있는 게이트
        - `!defeated && !settled` 보스
     8. **발사**: `fireCooldownMs -= dtMs`. `firing`이 false면 `fireCooldownMs = Math.max(0, fireCooldownMs)` 후 건너뛴다. true이고 `fireCooldownMs <= 0`이면 일제사격 1회를 한 뒤 `fireCooldownMs += interval`이다. `interval = baseFireIntervalMs / (1 + fireRateBonusPerLevel * upgrades.fireRate)`.
        - `P = Math.min(units, baseProjectilesPerVolley + projectilesPerMultishotLevel * upgrades.multishot)`. `P === 0`이면 쏘지 않는다.
        - `total = units * unitDamage * (1 + damageBonusPerLevel * upgrades.damage) * (1 + multishotDamageBonusPerLevel * upgrades.multishot)`, `perShot = total / P`
        - `volleyId = nextVolleyId++`, `spreadR = Math.min(radius, projectileMaxSpreadRadiusM)`, `halfAngle = multishotSpreadRadPerLevel * upgrades.multishot`
        - i = 0..P-1: `t = P === 1 ? 0 : (2 * i) / (P - 1) - 1`. 투사체 `{ id: nextProjectileId++, volleyId, x: x + spreadR * t, z: z + projectileSpawnAheadM, vx: projectileSpeedMps * Math.tan(halfAngle * t), damage: perShot, travelledM: 0, alive: true }`
        - `volley { count: P }`를 발생시킨다.
     9. **투사체 이동·충돌**(alive만): `prevZ = p.z`, `dz = projectileSpeedMps * dtS`, `p.z += dz`, `p.x += p.vx * dtS`, `p.travelledM += dz`. `p.travelledM > projectileRangeM || Math.abs(p.x) > roadHalfWidthM + 1`이면 `alive = false`로 하고 다음 투사체로 넘어간다. 아니면 아래 후보 중 **목표 z가 가장 작은 하나**에만 맞힌다.
        - 적: `e.alive && Math.abs(p.x - e.x) <= enemyHalfWidthM && e.z >= prevZ - 0.5 && e.z <= p.z + 0.5`
        - 상자: `!c.broken && !c.passed && Math.abs(p.x - c.x) <= crateHalfWidthM && c.z >= prevZ && c.z <= p.z`
        - 게이트: `!g.passed && g.z >= prevZ && g.z <= p.z`이고, `side = p.x < 0 ? 'left' : 'right'`인 면이 `add`일 때만
        - 보스: `!b.defeated && !b.settled && b.z >= prevZ && b.z <= p.z + 0.5`(도로 전체를 막으므로 x 무관)
        - 적중 처리(모든 경우 `p.alive = false`):
          - 적: `e.hp -= p.damage`. `e.hp <= 0`이면 `alive = false`, `enemiesDefeated += 1`, `enemy-defeated`를 발생시킨다.
          - 상자: `c.hp -= p.damage * passive.crateDamageMultiplier`. `c.hp <= 0`이면 `broken = true`. 해당 강화가 `maxUpgradeLevel` 미만이면 `+1`(`bonusUnits 0`), 이미 최대면 `units = Math.min(unitCap, units + maxedUpgradeUnitBonus)`(`bonusUnits = maxedUpgradeUnitBonus`). `crate-broken { crateId, reward, level: 강화 후 레벨, bonusUnits }`를 발생시킨다.
          - 게이트: `g.lastHitVolley[side] !== p.volleyId`일 때만 `value += gateIncrementPerHit + passive.gateIncrementBonus`, `lastHitVolley[side] = p.volleyId`, `gate-hit { gateId, side, value }`를 발생시킨다. 같은 일제사격의 두 번째 투사체도 소모되지만 숫자는 오르지 않는다.
          - 보스: `b.hp -= p.damage * passive.bossDamageMultiplier`. `b.hp <= 0`이면 `defeated = true`, `hp = 0`, `bossesDefeated += 1`, `boss-defeated { byContact: false }`를 발생시킨다. `kind === 'final'`이면 승리 처리(아래 13)를 한다.
        - 루프가 끝나면 `state.projectiles = state.projectiles.filter((p) => p.alive)`, `state.enemies = state.enemies.filter((e) => e.alive)`.
     10. **게이트 통과**: `!g.passed && g.z <= z`인 게이트마다 `side = x < 0 ? 'left' : 'right'`, `before = units`. `add`면 `units = clamp(units + value, 0, unitCap)`, `multiply`면 `units = Math.min(unitCap, units * factor)`. `passed = true`, `chosenSide = side`. `gate-passed { gateId, side, unitsBefore: before, unitsAfter: units }`를 발생시키고, `units < before`이면 `units-lost { count: before - units, cause: 'gate', guarded: false }`도 발생시킨다.
     11. **상자 지나감**: `!c.passed && c.z <= z`이면 `passed = true`(효과 없음).
     12. **보스 정산**: `!b.defeated && !b.settled && z >= b.z - bossStopDistanceM`인 보스마다 `remaining = Math.ceil(b.hp)`.
         - `units > remaining`이면 `units -= remaining`, `hp = 0`, `defeated = settled = true`, `bossesDefeated += 1`. `remaining > 0`이면 `units-lost { count: remaining, cause: 'boss', guarded: false }`, 이어서 `boss-defeated { byContact: true }`를 발생시킨다. `final`이면 승리 처리를 한다.
         - 아니면 `lost = units`, `units = 0`, `settled = true`. `units-lost { count: lost, cause: 'boss', guarded: false }`를 발생시킨다(패배는 14에서).
     13. **승리**: 최종 보스가 처치되면(사격이든 정산이든) `phase = 'victory'`, `finished { outcome: 'victory' }`를 **한 번만** 발생시키고 step을 즉시 끝낸다.
     14. **패배**: `phase === 'running' && units <= 0`이면 `phase = 'defeat'`, `finished { outcome: 'defeat' }`.
- `clamp`, `moveToward`는 파일 내부 헬퍼로 둔다.

### I03. 규칙 단위 테스트

- Related Files:
  - `src/game/squad/squadSimulation.test.ts` :: 규칙·결정성·밸런스 테스트; new

#### Details
- 헬퍼: `const STEP = 1000 / 60; const idle: SquadInput = { axis: 0, targetX: null };`, `runFor(state, ms, input)`는 STEP 단위로 `advanceSquad`를 호출하며 이벤트를 모은다. 시나리오마다 작은 `SquadCourse`를 직접 만든다(빈 배열 허용).
- 케이스:
  1. `createSquadState('player-default').units === 7`, `('goth-student').units === 5`, `phase === 'ready'`, `enemyRoster`에 자기 자신이 없고 길이 4.
  2. `createSquadState` 후 `state.gates[0].left`를 바꿔도 `SQUAD_COURSE.gates[0].left`는 그대로다.
  3. `ready` 상태에서 `advanceSquad`는 `[]`를 반환하고 z가 0으로 유지된다. `startSquadRun` 후 1초 → `z ≈ 10`, `elapsedMs ≈ 1000`.
  4. `axis: 1`로 1초 → `x === 4`(제한). `targetX: -2`로 0.1초 → `x ≈ -1.2`(12 m/s).
  5. 게이트 통과: `add(5)` 왼쪽(x=-2) → units 5→10. `multiply(3)` → ×3. `add(-10)`(units 5) → 0, `units-lost cause 'gate'`, 이어서 `finished defeat`.
  6. 게이트 적중: 오른쪽 `add(-8)` 게이트 하나만 있는 코스에서 x=+2를 유지하면 일제사격마다 value가 정확히 1씩 오른다(gate-hit 이벤트 수 = value 증가량). Hiyori는 2씩 오른다. `multiply` 면은 적중 이벤트가 없다.
  7. 사격 없음: 대상이 없는 빈 코스에서는 `volley` 이벤트가 0개다.
  8. 일제사격 수: units 5, multishot 0 → count 3. multishot 2 → `min(units, 7)`.
  9. 적 접촉: hp 999인 적 1명 웨이브가 부대에 닿으면 units −1, `units-lost cause 'enemy'`. Mary는 접촉 5번째에서 `guarded: true`, 부대원이 줄지 않는다.
  10. 상자: hp 1 상자를 부수면 해당 강화 레벨 +1과 `crate-broken`. 레벨 4에서 다시 부수면 units +5, `bonusUnits 5`. Toa의 상자 피해는 1.2배다(같은 피해 투사체로 남은 hp 비교).
  11. 보스 정산: z=20에 hp 30 보스 하나만 있는 코스에서 `state.units = 50`, `state.fireCooldownMs = Infinity`(사격을 막아 정산만 검증) → z 18 도달 시 units 20, `units-lost cause 'boss' count 30`, `boss-defeated byContact true`. 같은 조건에서 units 10 → units 0, `finished defeat`. Rang은 사격 시 보스 피해가 1.1배다(사격을 허용한 별도 케이스에서 같은 일제사격 후 남은 hp 비교).
  12. 최종 보스 처치 시 `finished victory`가 정확히 한 번이고, 이후 `advanceSquad`는 `[]`.
  13. 구간: 기본 코스에서 z가 600, 1200을 지날 때 `section-changed` 2와 3이 순서대로 나온다(밸런스와 무관하게 큰 units로 테스트하려면 hp를 낮춘 커스텀 코스 사용).
  14. 상한: units 600에서 `multiply(2)` → 999.
  15. 결정성: 같은 캐릭터·입력 시퀀스로 두 번 돌린 최종 `createSquadResult`(finishedAt 고정)가 `toEqual`이다.

### I04. 밸런스 봇 테스트

#### Details
- `greedyBot(state): SquadInput`:
  - z 차이 50m 이내의 다음 미통과 게이트가 있으면 현재 값으로 왼쪽·오른쪽 결과(add: units+value, multiply: units×factor)를 계산한다. 더 큰 쪽(같으면 왼쪽)으로 `targetX = ±2.5`.
  - 게이트가 없으면 40m 이내의 다음 미파괴 상자의 x.
  - 둘 다 없으면 `targetX: 0`.
- `worstBot(state)`: 게이트에서 더 작은 쪽(같으면 오른쪽)을 고르고, 상자는 노리지 않으며, 그 외에는 `targetX: 0`.
- 테스트(캐릭터 `goth-student`, 패시브 영향이 가장 작은 기본 계열):
  - `greedyBot`으로 최대 200초 시뮬레이션 → `phase === 'victory'`, `remainingUnits > 0`, 경과 시간 175~185초.
  - `worstBot` → `phase === 'defeat'`.
  - 5명 모두 `greedyBot`으로 victory(`it.each`).
- **튜닝 허용 범위**: 위 테스트가 실패하면 규칙 코드가 아니라 `SQUAD_CONFIG`의 수치(`enemySpeedMps`, `projectileRangeM`, `baseFireIntervalMs`, 강화 계수)와 `SQUAD_COURSE`의 값(게이트 값, 웨이브 수·hp, 상자 hp, 보스 hp)만 조정한다. 최종 변경값을 이 파일 Progress에 표로 기록하고, 같은 커밋에서 T01 파일의 데이터 표도 갱신한다.

## Acceptance Criteria
- [x] I03의 15개 케이스와 I04의 밸런스 테스트(7개 `it`)가 통과한다.
- [x] `squadSimulation.ts`에 `Math.random`, `Date.now`, Phaser/React import가 없다.
- [x] 기존 테스트가 모두 통과한다.

## Validation
- `npx vitest run src/game/squad` — 전부 통과
- `npm run typecheck && npm run lint` — 오류 0
- `npm test` — 전체 통과

## Commit Message
```text
feat(squad): implement clone march simulation and balance bots

Plan: 2026-11-27-clone-march-mode
Phase: P02-squad-simulation
Task: T02-squad-simulation-engine

- Add deterministic fixed-step squad simulation with gates, waves, crates and bosses
- Apply squad passives, upgrade levels and boss contact settlement
- Cover rules, determinism and greedy/worst balance bots with vitest
```

## Progress
- [x] 구현 완료
- [x] 검증 통과
- commit: see this task's commit in Git history
- 2026-11-27 실행 기록:
  - 테스트는 `squadSimulation.test.ts` 24개다. 청사진 15개 규칙에 일시정지·HUD 보스 2개를 더했고, 밸런스 7개(탐욕 1, 최악 1, 5명 탐욕 5)가 있다. 전체 squad 40개, 전체 406개가 통과한다.
  - 투사체 적중 대상은 판별 유니온 `ProjectileHit` 하나로 고른다(가장 가까운 z 하나만).
  - **밸런스 튜닝(규칙 변경 없음, 코스 값만)**: 처음 값으로도 밸런스 테스트는 통과했다. 하지만 탐욕 봇이 2:00에 999(상한)에 도달해 3구간 내내 숫자가 고정됐다. 그러면 HUD가 변하지 않고, 기록(남은 부대원)이 모두 999 동률이 된다. 그래서 아래처럼 바꿨다.
    | 항목 | 변경 전 | 변경 후 |
    | --- | --- | --- |
    | 게이트 780 왼쪽 | mul(2) | add(30) |
    | 게이트 1120 왼쪽 | mul(2) | add(40) |
    | 게이트 1380 | add(40) / mul(2) | add(80) / add(-50) |
    | 게이트 1620 왼쪽 | mul(2) | add(60) |
    | 3구간 웨이브 | 30·40·50·60명, hp 10 | 40·60·80·100명, hp 20 |
    | 2번째 보스 hp | 900 | 2000 |
    | 최종 보스 hp | 2500 | 8000 |
  - 튜닝 후 측정(1/60초 스텝): 탐욕 봇은 1:00에 약 210, 2:00에 약 400, 클리어 시 600~656(Hiyori 920), 178초 클리어다. 최악 봇은 59.8초에 패배한다(Hiyori는 119.8초). 3구간은 아직 쉬운 편이라 P03-T04 실제 플레이에서 다시 본다. Hiyori 패시브(게이트 +2)가 가장 강하다는 점도 함께 확인한다.
