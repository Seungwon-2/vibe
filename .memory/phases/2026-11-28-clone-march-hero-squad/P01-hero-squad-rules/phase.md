# Phase: P01 Hero Squad Rules

영웅 3명 부대의 규칙, 스킬, 스테이지, 진행 저장소를 순수 TypeScript로 만든다. 각 Task가 끝날 때마다 앱 전체 typecheck·테스트가 통과해야 한다(필요한 호출부는 최소한으로 함께 고친다).

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `done ✅` | `SquadRunSetup`(영웅 3명·레벨·스테이지), 영웅 사격, 패시브 합성, 적 명단 2명, 보스 캐릭터 지정. 호출부는 임시 브리지로 유지 | [T01](./T01-hero-squad-state.md) |
| T02 | `in_progress 🔵` | 영웅 스킬 5종(쿨다운·탭 발동), 결계·연사 버프, 피해 이벤트, HUD 스킬 상태 | [T02](./T02-hero-skills.md) |
| T03 | `pending` | 스테이지 10개(1~9 코스 틀 + 배율, 10 = 기존 3분 코스), 스테이지별 구간·테마, 밸런스 봇 | [T03](./T03-stages-and-balance.md) |
| T04 | `pending` | `running-action:squad-progress:v1` 진행 저장소, 보상 계산, 레벨업 비용, 경제 검증 | [T04](./T04-progress-store.md) |

## Progress
- done: 1/4 (active: T02)
