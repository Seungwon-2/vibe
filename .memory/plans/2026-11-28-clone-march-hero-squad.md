# Plan: 분신 대행진 영웅 부대 업그레이드

- Branch: `namgung`. `project02`에는 커밋하거나 push하지 않는다.
- Decisions: [2026-11-28-clone-march-hero-squad](../decisions/2026-11-28-clone-march-hero-squad.md)
- Base: [2026-11-27-clone-march-mode](./2026-11-27-clone-march-mode.md) 완료 상태에서 시작한다.

## Goal
분신 대행진을 "영웅 3명 + 분신 병사" 부대, 탭 발동 스킬 카드, 피해 숫자, 스테이지 10개, 별빛 코인·영웅 조각 레벨업 구조로 업그레이드한다. 팀 캐릭터와 오리지널 이름을 쓰고, 참고 게임의 이름·그림·UI는 쓰지 않는다.

측정 가능한 완료 조건:
- 모드 선택 → 스테이지 선택 → 영웅 편성(3명, 레벨업) → 전투(스킬 카드 3장) → 결과(보상, 다음 스테이지) 흐름이 동작한다.
- 밸런스 봇: 스테이지 1은 Lv1 탐욕 봇이 클리어하고 최악 봇은 실패한다. 스테이지 9는 Lv5 클리어·Lv1 실패, 스테이지 10은 Lv6 클리어·Lv3 실패다.
- 경제 검증: 스테이지 1~9 첫 클리어 보상만으로 같은 영웅 3명을 Lv6까지 올릴 수 있다.
- 진행이 `running-action:squad-progress:v1`에 저장되고, 러너 프로필·지갑은 바뀌지 않는다.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`가 모두 통과한다.

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | 화면과 무관하게 vitest로 검증하는 규칙 레이어: 영웅 3명 상태·사격·패시브 합성, 스킬, 스테이지 10개와 밸런스, 진행 저장소·보상·레벨업 | [P01](../phases/2026-11-28-clone-march-hero-squad/P01-hero-squad-rules/phase.md) |
| P02 | `pending` | Phaser·React 레이어: 영웅·스킬 효과·피해 숫자 렌더링, 스킬 카드 HUD, 스테이지 선택·영웅 편성·결과 화면과 App 흐름, 최종 검증 | [P02](../phases/2026-11-28-clone-march-hero-squad/P02-hero-squad-client/phase.md) |

## Phase 분리 근거
- P01은 순수 TypeScript 규칙과 저장소로, 화면 없이 vitest와 밸런스 봇으로 완결 검증된다.
- P02는 P01의 API를 쓰는 UI 레이어다. 화면 흐름(스테이지 선택·편성)이 생기기 전까지 App은 임시 브리지(P01-T01)로 기존 흐름을 유지한다.
