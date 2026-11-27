# Current Context

## Active Plan
[분신 대행진 (Clone March) 모드](./plans/2026-11-27-clone-march-mode.md)

## Active Phase
[P01 Back-View Art](./phases/2026-11-27-clone-march-mode/P01-back-view-art/phase.md)

## Active Task
[T03 Back Frame Extraction](./phases/2026-11-27-clone-march-mode/P01-back-view-art/T03-back-frame-extraction.md)

## Status
- P01-T01 완료: 시트 레이아웃 계약, 참조 패널 5장, 생성 가이드, `npm run test:scripts`.
- P01-T02 완료: 뒷모습 시트 5장(`assets/character/reference/squad/*-back-motion.png`) 사용자 승인(2026-11-27, Toa는 2A안). Claude가 Claude in Chrome으로 사용자의 ChatGPT를 조작해 생성했다.
- T03 주의: Rin 1행 최소 간격 6px → Rin에 `mergeGapPx: 4` override 필요. Rang 발밑 옅은 그림자와 흰/은색 머리 가장자리는 proof에서 확인.
- Branch: `namgung`. `project02`에는 커밋·push하지 않는다(push 시 자동 배포).
- 이 포인터는 `namgung` 전용이다. `project02`의 이전 포인터는 팀원의 [Runner Feedback Recovery P03-T04](./phases/2026-11-12-runner-feedback-recovery/P03-runtime-and-release-check/T04-feedback-regression-and-release.md)(미완료)이며, `project02`와 합칠 때 이 파일은 충돌할 수 있다.

## Next Step (IMPORTANT)
T03 청사진을 읽고 `scripts/build-squad-back-frames.mjs`(분할·정규화·`--check`)와 `scripts/build-squad-back-frames.test.mjs`를 구현한다. `SQUAD_SHEETS`의 Rin 항목에 `mergeGapPx: 4`를 넣고 `npm run assets:squad`를 실행한 뒤, proof 5장을 시각 검토한다.
