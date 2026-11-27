# Phase: P01 Back-View Art

뒷모습 모션 시트를 만들고(사용자, ChatGPT), 승인하고, 게임용 384×384 프레임으로 추출한다. D04에 따라 이 Phase가 끝나기 전에는 P02/P03을 시작하지 않는다.

## Tasks
| Task | Status | Summary | Blueprint |
| :--- | :--- | :--- | :--- |
| T01 | `done ✅` | 참조 패널 크롭 스크립트, 시트 레이아웃 계약, 캐릭터별 ChatGPT 프롬프트 가이드 작성, `npm run test:scripts` 추가 | [T01](./T01-generation-kit.md) |
| T02 | `in_progress 🔵` | 사용자가 생성한 5장 시트를 규격·화풍 체크리스트로 검사하고 사용자 승인을 기록 | [T02](./T02-sheet-approval-gate.md) |
| T03 | `pending` | 승인된 시트에서 달리기 8·공격 8·정지 1 프레임을 추출하는 스크립트와 `--check` 검증 | [T03](./T03-back-frame-extraction.md) |

## Progress
- done: 1/3 (active: T02)
