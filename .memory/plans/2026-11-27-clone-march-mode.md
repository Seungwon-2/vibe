# Plan: 분신 대행진 (Clone March) 모드

- Branch: `namgung` (`project02`의 `4147a2a`에서 분기). `project02`에는 커밋하거나 push하지 않는다.
- Decisions: [2026-11-27-clone-march-mode](../decisions/2026-11-27-clone-march-mode.md)

## Goal
기존 러너는 그대로 둔 채 모드 선택 화면에 세 번째 모드 "분신 대행진"을 추가한다. 세로(9:16) 화면에서, 선택한 캐릭터의 뒷모습 분신 부대가 원근감 있는 직선 도로를 약 3분 동안 달린다. 부대는 +/−/× 게이트로 수를 바꾸고, 소품 탄환으로 그림자 적·보급 상자·보스 3체를 공격한다.

측정 가능한 완료 조건:
- 5명 캐릭터 모두 승인된 뒷모습 시트에서 추출한 프레임(달리기 8 + 공격 8 + 정지 1)으로 플레이할 수 있다.
- 탐욕 봇 시뮬레이션은 코스를 클리어하고, 최악 선택 봇은 실패한다(밸런스 테스트).
- 클리어 기록이 `running-action:squad-records:v1`에 캐릭터별로 저장된다.
- 기존 테스트 366개를 포함한 `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`가 모두 통과한다.
- 새 `npm run test:scripts`로 `scripts/*.test.mjs`(기존 6개 + 추출 스크립트 6개)가 모두 통과한다.

## 범위에 추가된 인접 작업 (2026-11-27 사용자 승인)
- P01-T01: `npm run test:scripts` 추가(vitest가 `scripts/` 테스트를 실행하지 않는 문제)
- P03-T04: README의 러너 패시브·해금 설명을 `characterAbilities.ts`와 일치시킴

## Phases
| Phase | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| P01 | `in_progress` | 뒷모습 시트 생성 키트 → 사용자 생성·승인 → 게임 프레임 추출. 외부 생성(ChatGPT)과 사용자 승인이 끝나야 다음 Phase를 시작할 수 있다. | [P01](../phases/2026-11-27-clone-march-mode/P01-back-view-art/phase.md) |
| P02 | `pending` | Phaser와 무관한 순수 TypeScript 게임 규칙(코스, 게이트, 적, 상자, 보스, 패시브)과 로컬 기록 저장소 | [P02](../phases/2026-11-27-clone-march-mode/P02-squad-simulation/phase.md) |
| P03 | `pending` | 유사 3D 투영 Phaser 렌더러, 세로 게임 화면·HUD, 모드 선택·캐릭터 선택·결과 화면 연결, 최종 검증 | [P03](../phases/2026-11-27-clone-march-mode/P03-squad-client/phase.md) |

## Phase 분리 근거
- P01은 사용자가 외부 도구로 그림을 생성하고 승인해야 끝나는 외부 의존 마일스톤이다(D04, D06).
- P02는 화면 없이 vitest로 완결 검증되는 도메인 규칙 레이어다.
- P03은 Phaser·React UI 레이어로, P01의 프레임과 P02의 규칙이 모두 필요하다.
