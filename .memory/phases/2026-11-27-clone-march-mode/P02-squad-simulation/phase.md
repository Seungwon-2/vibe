# Phase: P02 Squad Simulation

Phaser와 React에 의존하지 않는 순수 TypeScript 게임 규칙과 기록 저장소를 만든다. 모든 규칙은 결정적(난수 없음)이며 vitest로 검증한다.

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `in_progress 🔵` | 타입, 튜닝 상수, 캐릭터 패시브, 대형(formation) 계산, 3구간 코스 데이터 | [T01](./T01-squad-model-and-course.md) |
| T02 | `pending` | `advanceSquad` 시뮬레이션(이동·사격·게이트·적·상자·보스 정산·승패)과 밸런스 봇 테스트 | [T02](./T02-squad-simulation-engine.md) |
| T03 | `pending` | `running-action:squad-records:v1` 캐릭터별 클리어 기록 저장소 | [T03](./T03-squad-record-store.md) |

## Progress
- done: 0/3 (active: T01)
