# Task: T02 메리 달리기 후보와 전후 비교 제작

## Status: done

## Goal

메리 5·11번을 중심으로 몸이 눌려 보이는 구간을 보정하고, 토아와 메리 수정 전후를 같은 속도로 검토할 수 있게 한다.

## Decision Summary

- 기존 메리 포즈를 살리며 4–6번과 10–12번을 먼저 본다. 전체 12장 중 추가로 보정한 컷은 이유를 기록한다.
- 후보는 검토 폴더에 둔다. 이 작업의 완료 조건은 비교 자료 전달이다.

## Implementation

### I01. 후보 프레임 제작

- **Related Files**
  - `public/assets/character/game-motion/tokino-mary/detail/run-01.png`부터 `run-12.png` — 384×384 투명 PNG 원본 확인용.
  - `public/assets/character/game-motion/goth-student/detail/run-01.webp`부터 `run-12.webp` — 토아 참조용.
  - 이 작업 폴더의 `review/proportions.csv`, `review/comparison.md` — T01 측정값 확인용.
  - `review/mary-run-candidate/run-NN.png`와 `review/mary-run-candidate/manifest.json` — 신규.

#### Details

- **Signatures & Types** — 게임 API 변경은 필요하지 않다. 파일명 `run-NN.png`는 기존 프레임 번호 `01`–`12`를 사용한다.
- **Data & Schema Fields** — `manifest.json`은 `characterId` 고정값 `tokino-mary`, `revision` 양의 정수, `width`와 `height` 각각 384, `pivot` 값 `[192,360]`, `fps` 값 20, `frames` 12개를 가진다. 각 프레임의 `number`는 1–12, `originalSha256`은 64자리 소문자 16진 문자열, `candidateSha256`은 같은 형식 또는 `null`, `note`는 문자열이다. 원본을 쓰는 컷은 `candidateSha256`을 `null`로 둔다.
- **Execution Flow**
  1. 메리와 토아의 12장, 크기, 발 기준선을 확인한다. T01의 근거를 바탕으로 머리·골반 위치와 접지 컷을 확인한다.
  2. 5·11번의 머리 크기, 골반 높이와 발 디딤을 보정한다. 4·6·10·12번은 연결에 필요한 컷만 손본다. 메리의 기존 보폭, 의상, 소품과 공중에서 자연스럽게 올라오는 발의 높이를 살린다.
  3. 전후를 12장·20fps로 재생한다. 착지 때 발이 미끄러져 보이는 구간과 12→1 전환을 확인한다. 추가 보정 컷과 이유는 목록에 기록한다.
  4. 프레임의 크기나 알파 채널이 맞지 않거나 앞뒤 포즈가 이어지지 않으면 후보를 고친 뒤 재검토한다.

### I02. 사용자 비교본 제작

- **Related Files**
  - `review/mary-run-review.html` 및 `review/mary-run-review.png` — 신규 반복 재생 비교판과 12장 정지 비교판.

#### Details

- 토아 기준, 메리 기존, 메리 후보를 세 줄에 배치하고 같은 표시 크기와 발 기준선을 적용한다. HTML은 에셋을 문서 안에 포함해 오프라인에서 연다.
- 세 행은 같은 시계로 50ms마다 한 프레임씩 반복한다. 일시정지, 프레임 넘기기, 현재 컷 번호, 후보 버전, 20fps를 표시한다. 정지 비교판에 5·11번과 수정 컷을 표시한다.
- 두 비교 자료와 후보 버전을 사용자에게 전달하고 적용 여부를 확인받는다.

## Acceptance Criteria

- [x] 12장·20fps이며, 수정 컷의 투명 캔버스는 384×384, 발 기준점은 (192,360)이다.
- [x] 토아와 메리 수정 전후를 같은 크기와 속도로 비교할 수 있다.
- [x] 수정 컷과 해시, 버전을 기록했고 사용자 전달용 비교 자료를 만들었다.

## Validation

- 후보 PNG의 크기와 알파를 검사하고 `Get-FileHash -Algorithm SHA256 -LiteralPath <파일>` 결과를 목록과 대조한다.
- HTML에서 세 행의 재생, 일시정지, 프레임 넘기기와 12→1 연결을 확인한다. 정지 비교판의 순서와 일치해야 한다.

## Commit Message

```text
art(mary): prepare run cycle candidates for review

Plan: 2026-11-27-character-motion-proportions
Phase: P01-motion-review
Task: T02-prepare-mary-run-review
```

## Progress

- [x] 후보 v1은 05·11번을 보정했다. 두 컷에서 불투명 영역 상단이 원본보다 16px 위로 이동했고, X 범위와 부츠 최하단 Y는 원본과 일치했다. 부츠 최하단은 접지 여부를 직접 나타내는 수치가 아니다.
- [x] PNG 규격과 원본·후보 해시를 검증했다. HTML의 20fps 동기 재생, 일시정지, 컷 이동, 12→1 반복을 가상 브라우저 시계로 검증했다. 정지 비교판의 시각 확인은 완료했으며 실제 게임 플레이 확인은 T03에 남아 있다.

## ImageGen 편집 프롬프트

기본 제공 ImageGen에서 기존 투명 프레임을 하나씩 편집했다. 아래의 `{NN}`은 05 또는 11이다.

```text
Use case: precise-object-edit. Edit the supplied transparent game sprite, Mary running frame {NN}, for a production 12-frame runner cycle. Output exactly one isolated full-body sprite with real alpha transparency. Match the supplied art as closely as possible, including the same blonde hair curls and teal-black bow, iris colors, chibi facial features and gaze, black and cream outfit, gold fasteners, tiny brown bear accessory, striped socks, boots, line weight and colors. Keep the same right-facing angle, arm swing, stride silhouette and limb assignments; keep both feet and front boot contact height and horizontal placement identical. Correct only the slight upper-body collapse: raise the eyes and head by approximately 12–16 pixels on the reference's 384×384 coordinate scale, lift the hip seam about 10–12 pixels, and retain the apparent head size from the reference. Keep the existing silhouette of the character and redraw the waist-to-leg join to preserve the natural reach, weight and knee flex; no extra bounce. Retain the original framing and relative sprite placement, square canvas, full hair and shoes, spare transparent area on all sides. No shadows, backdrop, lettering, borders, anatomy changes beyond the small vertical posture correction, or stylistic redesign.
```
