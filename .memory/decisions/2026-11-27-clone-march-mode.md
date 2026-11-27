# Decisions: 분신 대행진 (Clone March) 모드

- Date: 2026-11-27
- Status: Confirmed
- Branch: `namgung` (`project02`의 `4147a2a`에서 분기)
- 장르 참고: 모바일 광고형 "크라우드 러너 / 게이트 러너". 특정 게임의 이름·아트·UI는 쓰지 않고, 팀 캐릭터로 오리지널 모드를 만든다.

## D01. 앱 통합 방식
- **Chosen**: 기존 러너는 그대로 두고, 모드 선택 화면(`src/app/screens/ModeSelect.tsx`)에 세 번째 모드로 추가한다.
- **Rationale**: 캐릭터 선택·오디오·설정·로컬 저장을 재사용하고 기존 테스트 366개를 유지한다. 팀 branch(`project02`)와 합치거나 비교할 때 충돌이 가장 적다.

## D02. 화면 방향
- **Chosen**: 세로(9:16) 고정. PC에서는 가운데 세로 플레이 영역에 양옆을 배경으로 채운다. 가로로 돌리면 진행을 일시정지하고 "세로로 돌려주세요" 안내를 띄운다.
- **Rationale**: 원근 도로의 앞쪽 시야가 길어서 몰려오는 적과 게이트를 미리 볼 수 있다. 메뉴와 캐릭터 선택 화면은 이미 portrait 레이아웃이 있다(`src/styles/global.css`).

## D03. 부대 구성
- **Chosen**: 캐릭터 선택에서 고른 캐릭터가 맨 앞의 리더가 되고, 부대원은 같은 캐릭터의 작은 분신으로 채운다.
- **Rationale**: 캐릭터당 뒷모습 모션 1세트로 충분하고, 캐릭터를 고르는 의미가 유지된다.

## D04. 뒷모습 그래픽 확보 순서
- **Chosen**: 뒷모습 모션 시트를 먼저 생성하고 승인한 뒤 게임 개발을 시작한다. 임시 그래픽으로 먼저 개발하지 않는다.
- **Rationale**: 사용자가 처음부터 최종 그래픽 기준으로 개발하기를 선택했다. 시트가 탈락하면 일정이 밀리는 위험을 감수한다. 이전에도 이미지 생성 초안이 포즈 변형과 배경 잔여물 때문에 탈락한 이력이 있다(`2026-10-26-rin-unified-motion.md`).

## D05. 공격 표현
- **Chosen**: 캐릭터마다 시그니처 소품으로 원거리 공격을 한다.
  - Rin: 빗자루에서 구름탄
  - Toa: 보라색 산탄총에서 보라 탄환
  - Rang: 방울 달린 쇠몽둥이에서 방울 충격파
  - Hiyori: 새장에서 분홍 영혼불꽃
  - Mary: 곰인형에서 음표
  - 시트에는 소품을 앞으로 겨누며 달리는 포즈만 들어간다. 탄환과 이펙트는 코드로 그린다.
- **Rationale**: 각 시트의 PROP 칸에 있는 원래 디자인과 이어지고 캐릭터 개성이 산다.

## D06. 첫 버전 캐릭터 범위
- **Chosen**: Rin, Toa, Rang, Hiyori, Mary 5명의 뒷모습 시트를 모두 승인한 뒤 게임 개발을 시작한다. 공개 시 5명 모두 선택할 수 있다.
- **Rationale**: 사용자의 선택이다. 한 명의 시트만 반복 탈락해도 개발 시작 전체가 늦어지는 위험을 감수한다.

## D07. 뒷모습 시트 동작 구성
- **Chosen**: 캐릭터마다 아래 세 가지를 담은 시트를 만든다.
  - BACK RUN 8컷: 소품을 들고 달리는 뒷모습, 반복 재생
  - BACK ATTACK 8컷: 소품을 앞으로 겨누며 달리는 뒷모습, 반복 재생
  - BACK REFERENCE 1장: 뒷모습 정지 그림
  - 부대원이 사라질 때는 코드로 연기 효과를, 좌우 이동은 코드 기울기로 표현한다.
  - 결과 화면은 기존 앞모습 VICTORY/CRY 프레임을 재사용한다(`public/assets/character/game-motion/<id>/victory-*`, `game-over-*`).
- **Rationale**: 시트가 단순할수록 생성 성공률이 높고, 칸이 커서 디테일이 살아난다. 시트는 기존 1536×1024 모션 스터디의 화풍과 구성을 따른다. 정확한 칸 좌표는 계획 단계에서 정한다.

## D08. 시트 생성 도구와 역할
- **Chosen**: ChatGPT 이미지 생성을 쓴다.
  - 참조 이미지: 기존 `assets/character/reference/*-motion-study.png`와 `assets/character/reference/stellive_sd_masters_512x512/*` 원본
  - Claude: 캐릭터별 프롬프트와 칸 규격 문서를 작성한다.
  - 사용자: 생성하고, 결과를 저장소에 넣는다.
  - 추출: `sharp` 기반 스크립트가 맡는다(기존 `scripts/motion-study-layout.mjs`, `scripts/character-frame-utils.mjs` 방식).
- **Rationale**: 참조 이미지 입력과 대화형 부분 수정을 지원한다. 기존 시트 생성 도구는 기록에 없다.

## D09. 게임 구조
- **Chosen**: 스테이지형, 총 길이 약 3분. 최종 보스를 쓰러뜨리면 클리어, 부대원이 0명이 되면 실패.
- **Rationale**: 광고형 진행과 가장 가깝고, 코스를 직접 설계해서 난이도를 조정할 수 있다.

## D10. 3분 구성
- **Chosen**: 스테이지 1개를 약 1분씩 3구간으로 나눈다. 1:00과 2:00에 중간 보스, 약 3:00에 최종 보스가 나온다. 실패하면 처음부터 다시 한다.
- **Rationale**: 한 번에 쭉 달리는 느낌을 유지하면서 1분마다 긴장감을 다시 올린다.

## D11. 적
- **Chosen**: 플레이 중인 캐릭터를 뺀 나머지 4명의 FRONT reference 그림을 어둡게 칠한 "그림자 분신"을 쓰고, 코드로 통통 튀는 움직임을 준다. 중간 보스와 최종 보스는 크게 키운 그림자 캐릭터에 HP 숫자를 붙인다.
- **Rationale**: 새 그림 생성 없이 팀 아트를 재사용한다. FRONT reference는 5명 모두의 시트 하단 REFERENCE 칸에 있다.

## D12. 게이트
- **Chosen**: +N, −N, ×2, ×3 게이트를 좌우 한 쌍으로 배치한다. +/− 게이트는 탄에 맞을 때마다 숫자가 1 오르고, × 게이트는 고정이다.
- **Rationale**: 경로 선택과 "나쁜 게이트를 쏴서 좋게 만들기" 판단이 함께 생긴다.

## D13. 강화 아이템
- **Chosen**: 코드로 그린, HP가 붙은 보급 상자를 둔다. 부수면 연사 속도, 공격력, 발사 수(부채꼴) 중 하나가 강화되고, 단계가 쌓이며 최대 단계가 있다. 강화는 그 판 안에서만 유지된다.
- **Rationale**: 부대 수 외에 화력 성장 축을 하나 더 두어 3분 동안의 단조로움을 줄인다. 영구 강화와 상점은 범위에서 제외한다.

## D14. 캐릭터 차이
- **Chosen**: 기본 공격 성능은 모두 같고, 캐릭터마다 작은 패시브를 1개씩 둔다. 값은 한 곳에서 관리한다.
  - 후보 예시: Rin 시작 부대 +2, Toa 상자 데미지 +20%, Rang 보스 데미지 +10%, Hiyori 게이트 숫자 상승 +1, Mary 부대원이 사라질 때 일정 확률로 버티기
  - 수치는 계획 단계에서 확정한다.
- **Rationale**: 균형 조정이 쉽고, 기존 러너의 패시브 관례(`src/game/characters/characterAbilities.ts`)와 같다.

## D15. 렌더링 방식
- **Chosen**: Phaser 3를 그대로 쓰고 유사 3D 원근 투영을 직접 구현한다. 게임 규칙 시뮬레이션은 좌우 위치 x와 진행 거리 z로 계산하고, 렌더링 단계에서만 화면 좌표로 변환한다. 도로는 직선이다.
- **Rationale**: 새 의존성이 없고, 팀 구조(`RunnerSimulation.ts` / `RunnerScene.ts` 분리)와 같아 vitest로 규칙을 테스트할 수 있다.

## D16. 세부 기본값 (사용자 승인)
- **Chosen**:
  1. 모드 이름: 분신 대행진 (영문 CLONE MARCH)
  2. 조작: 터치·마우스 좌우 드래그로 부대 이동, 키보드 ←/→ 또는 A/D, `P` 일시정지. 공격은 자동.
  3. 구간 테마·음악: 1구간 새벽 도심(`dawn-city`, `city.ogg`) → 2구간 달빛 숲길(`moonlit-forest`, `forest.ogg`) → 3구간 구름 위 하늘길(`cloud-skyway`, `sky.ogg`). 도로·난간·주변 배경은 코드로 그린다.
  4. 효과음: 첫 버전은 기존 효과음만 재사용한다(`src/audio/audioCatalog.ts`).
  5. 적 접촉: 적 1명이 부대에 닿으면 부대원 1명과 함께 사라진다.
  6. 보스 접촉: 보스는 길을 막고 서 있다. 닿기 전에 쓰러뜨리지 못하면 "남은 부대원 수 vs 보스 남은 HP"로 정산한다. 부대원이 더 많으면 그 차이만큼 남은 채로 통과하고, 적거나 같으면 실패한다.
  7. 리더: 부대원 1명으로 세고 가장 마지막에 사라진다. 부대원 0명이면 실패.
  8. 표시 상한: 부대원 스프라이트는 최대 80개까지 그리고, 그 이상은 머리 위 숫자만 늘린다. 숫자 상한은 999.
  9. 기록: 브라우저 localStorage에만 저장한다. 키는 `running-action:squad-records:v1`. 최고 기록은 클리어 시 남은 부대원 수이며, 같으면 더 빠른 시간이 우선한다. 서버 랭킹은 연결하지 않는다.
  10. 이어하기 없음: 도중에 나가면 그 판은 기록 없이 끝난다.
  11. 화면 흐름: 모드 선택 → 기존 캐릭터 선택 화면 재사용 → 새 게임 화면 → 결과 화면(앞모습 VICTORY/CRY).
  12. 검증: 규칙 로직은 vitest로 테스트하고, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`가 모두 통과해야 한다.
- **Rationale**: 기존 코드의 관례와 자산을 재사용하는 기본값으로, 사용자가 일괄 승인했다.

## 기존 코드에서 확인한 사항 (계획 수립용)
- `ModeSelect`의 `onSelect(mode: RunnerMode)`와 `RunnerMode = 'endless' | 'story'`(`src/game/runner/runnerTypes.ts`). `RunnerMode`는 기록·세션 타입에도 쓰이므로, 새 모드는 `RunnerMode`에 섞지 않고 별도 경로로 라우팅하는 방안을 검토한다.
- `src/App.tsx`의 `AppScreen` 유니온이 화면 전환을 담당한다. `RunScreen`은 lazy import이고, 빌드 시 RunScreen chunk 1.3MB 경고가 나온다. 새 게임 화면도 lazy import로 분리한다.
- `CharacterSelect`의 props는 `onConfirm(characterId)`, `onBack()`이라 그대로 재사용할 수 있다.
- 캐릭터 ID와 이름: `player-default`=Aokumo Rin, `goth-student`=Shizuki Toa, `cogane-rang`=Cogane Rang, `hanayo-hiyori`=Hanayo Hiyori, `tokino-mary`=Tokino Mary. 게임 프레임 경로 규칙은 `/assets/character/game-motion/<id>/<action>-NN.webp`(`src/game/characters/characterCatalog.ts`).
- 모션 시트 추출 도구: `scripts/motion-study-layout.mjs`(`MOTION_SHEETS`, `MOTION_BANDS`, `getMotionCellRect`), `scripts/build-motion-atlases.mjs`, `npm run assets:prepare` / `assets:validate`.
- 원본 시트 `assets/character/reference/*-motion-study.png`(1536×1024, 알파 없음, 옅은 배경)는 덮어쓰지 않는다. FRONT/SIDE/BACK reference는 시트 하단 REFERENCE 칸(대략 y 828~1024)에 있다.
- 러너 화면은 portrait일 때 일시정지한다(`src/app/screens/RunScreen.tsx:31`). 새 화면은 반대 조건이 필요하다.
- 기존 localStorage 키(`running-action:records:v1`, `running-action:personal-best:v1`, `running-action:profile:v1`)와 새 키는 충돌하지 않는다.
- 자동 배포(`.github/workflows/azure-static-web-apps-project02.yml`)는 `project02` push에서만 실행된다. `namgung` push는 배포를 일으키지 않는다.
- `.memory/current.md`는 팀원의 진행 중 계획(Runner Feedback Recovery P03-T04)을 가리킨다.
