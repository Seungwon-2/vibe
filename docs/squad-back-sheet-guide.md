# 분신 대행진 뒷모습 시트 생성 가이드

## 1. 목적

분신 대행진 모드에서는 부대가 화면 안쪽으로 달려가기 때문에, 캐릭터의 **뒷모습** 그림이 필요합니다. 기존 모션 스터디에는 오른쪽을 보는 측면 동작만 있습니다. 그래서 캐릭터마다 아래 구성의 시트를 ChatGPT 이미지 생성으로 한 장씩 만듭니다(결정 D07, D08).

- **BACK RUN 8컷**: 소품을 든 채 달리는 뒷모습(반복 재생)
- **BACK ATTACK 8컷**: 소품을 앞으로 겨누며 달리는 뒷모습(반복 재생)
- **BACK REFERENCE 1장**: 서 있는 뒷모습

탄환과 마법 효과는 게임 코드가 그립니다. 시트에는 캐릭터와 소품만 그립니다.

## 2. 준비물 (캐릭터마다 3장 업로드)

| 캐릭터 | 모션 스터디 | 참조 패널(FRONT/SIDE/BACK) | 512 원본 |
| --- | --- | --- | --- |
| Aokumo Rin | `assets/character/reference/aokumo-rin-motion-study.png` | `assets/character/reference/squad/aokumo-rin-reference-panel.png` | `assets/character/reference/stellive_sd_masters_512x512/01_aokumo_rin_master.png` |
| Shizuki Toa | `assets/character/reference/shizuki-toa-motion-study.png` | `assets/character/reference/squad/shizuki-toa-reference-panel.png` | `assets/character/reference/stellive_sd_masters_512x512/02_shizuki_toa_master.png` |
| Cogane Rang | `assets/character/reference/cogane-rang-motion-study.png` | `assets/character/reference/squad/cogane-rang-reference-panel.png` | `assets/character/reference/stellive_sd_masters_512x512/07_kogane_rang_master.png` |
| Hanayo Hiyori | `assets/character/reference/hanayo-hiyori-motion-study.png` | `assets/character/reference/squad/hanayo-hiyori-reference-panel.png` | `assets/character/reference/stellive_sd_masters_512x512/06_hanayo_hiyori_master.png` |
| Tokino Mary | `assets/character/reference/tokino-mary-motion-study.png` | `assets/character/reference/squad/tokino-mary-reference-panel.png` | `assets/character/reference/stellive_sd_masters_512x512/08_tokino_merry_master.png` |

참조 패널은 `npm run assets:squad-refs`로 다시 만들 수 있습니다.

## 3. 출력 규격 (필수)

- **크기**: 가로 1536×1024 PNG. ChatGPT에 "landscape 1536x1024"를 지정합니다.
- **배경**: 순백(#FFFFFF) 단색.
- **넣지 않을 것**: 칸 테두리, 격자, 글자, 라벨, 제목, 바닥 그림자, 먼지, 반짝이, 탄환·마법 효과.
- **배치**: 캔버스를 위아래로 3등분합니다. 행마다 높이가 약 341px이고, 각 포즈의 키는 행 높이 안(약 300px 이하)에 들어와야 합니다.
  - **1행 (y 0~341)**: 뒷모습 달리기 8포즈. 왼쪽부터 순서대로, 폭 약 192px 칸마다 하나씩 일정한 간격으로 둡니다. 포즈끼리 닿지 않게 최소 12px 간격을 둡니다.
  - **2행 (y 341~682)**: 소품을 앞(화면 안쪽)으로 겨누며 달리는 뒷모습 8포즈. 1행과 같은 간격입니다.
  - **3행 (y 682~1024)**: 가운데에 서 있는 뒷모습 1장.
- **크기와 시점**: 모든 포즈를 같은 크기와 같은 발 높이로 그립니다. 시점은 캐릭터 바로 뒤에서 약간 위에서 내려다보는 각도입니다.

추출 스크립트(`scripts/build-squad-back-frames.mjs`)는 흰 배경을 지운 뒤 행마다 포즈 개수를 셉니다. 포즈끼리 붙어 있거나 글자·그림자가 있으면 추출이 실패합니다.

## 4. 캐릭터별 프롬프트

각 캐릭터의 대화에 2절의 이미지 3장을 먼저 올린 뒤, 아래 프롬프트를 그대로 붙여 넣습니다.

### Aokumo Rin

```text
Using the uploaded motion study, reference panel and character master as the exact design source,
draw a clean sprite sheet of Aokumo Rin seen from directly BEHIND (back view, camera slightly above),
in the same chibi SD proportions, line art and soft cel shading as the motion study.
Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
Row 2 (middle third): 8 frames of a back-view running cycle while holding the broom with both hands and pointing it straight FORWARD, away from the viewer into the distance, with the broom raised so the bristle head shows just above her right shoulder; the broom must NOT stick out sideways. Evenly spaced, not touching.
Row 3 (bottom third): 1 standing back-view pose, centered.
In row 1 the character holds her broom (dark handle, brown bristles) low at her side in one hand.
Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames; nothing may overlap a neighbouring frame.
Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
very long silver-white twin tails with royal-blue streaks tied with dark navy ribbons, frilled black-and-white maid headdress with blue bows,
navy and royal-blue maid dress with white frills and a white apron tied in a bow at the back, white socks, blue shoes.
Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
projectiles or magic effects. Do not crop any part of the character or prop.
```

### Shizuki Toa

```text
Using the uploaded motion study, reference panel and character master as the exact design source,
draw a clean sprite sheet of Shizuki Toa seen from directly BEHIND (back view, camera slightly above),
in the same chibi SD proportions, line art and soft cel shading as the motion study.
Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
Row 2 (middle third): 8 frames of a back-view running cycle while aiming her purple shotgun straight FORWARD, away from the viewer into the distance: the stock is pressed against her right shoulder, both hands hold the gun, and the barrel points into the scene so it is mostly hidden by her head; the gun must NOT be held horizontally or stick out sideways. Evenly spaced, not touching.
Row 3 (bottom third): 1 standing back-view pose, centered.
In row 1 the character carries her purple shotgun resting on her shoulder, kept close to her body.
Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames; nothing may overlap a neighbouring frame.
Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
long black hair with a purple sheen in low twin tails tied with fluffy white hair ties, black blazer over a grey shirt with a magenta bow,
purple plaid pleated skirt, black knee socks, black shoes, purple double-barrel shotgun with a small ghost charm.
Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
projectiles or magic effects. Do not crop any part of the character or prop.
```

### Cogane Rang

```text
Using the uploaded motion study, reference panel and character master as the exact design source,
draw a clean sprite sheet of Cogane Rang seen from directly BEHIND (back view, camera slightly above),
in the same chibi SD proportions, line art and soft cel shading as the motion study.
Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
Row 2 (middle third): 8 frames of a back-view running cycle while thrusting her black spiked club straight FORWARD, away from the viewer into the distance, held with both hands so the spiked head shows just above her right shoulder; the club must NOT stick out sideways. Evenly spaced, not touching.
Row 3 (bottom third): 1 standing back-view pose, centered.
In row 1 the character carries her black spiked club upright over her shoulder, kept close to her body. Keep her striped tiger tail close to her legs.
Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames; nothing may overlap a neighbouring frame.
Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
messy silver-grey hair with orange-striped tiger ears and large golden bells on both sides of the head, black crop top,
wide white kimono-style sleeves with gold trim, brown and gold short skirt, white leg wraps, black shoes,
long brown-and-orange striped tiger tail, black spiked club (kanabo) with gold rings and a bell on a chain.
Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
projectiles or magic effects. Do not crop any part of the character or prop.
```

### Hanayo Hiyori

```text
Using the uploaded motion study, reference panel and character master as the exact design source,
draw a clean sprite sheet of Hanayo Hiyori seen from directly BEHIND (back view, camera slightly above),
in the same chibi SD proportions, line art and soft cel shading as the motion study.
Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
Row 2 (middle third): 8 frames of a back-view running cycle while holding her black birdcage raised straight FORWARD with both hands at head height, so the top of the cage peeks above her head; the cage must NOT stick out sideways. Evenly spaced, not touching.
Row 3 (bottom third): 1 standing back-view pose, centered.
In row 1 the character carries her black birdcage (with a pink spirit flame inside) close to her side. Keep her sheer cape close to her body.
Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames; nothing may overlap a neighbouring frame.
Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
long light ash-brown twin tails fading to pink and pale yellow at the tips, large white bow headdress with a pink cherry blossom,
white and pink frilly dress with grey plaid accents and a long sheer white cape, white socks, black shoes.
Do not draw the floating pink spirit flames around her body; only the flame inside the birdcage.
Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
projectiles or magic effects. Do not crop any part of the character or prop.
```

### Tokino Mary

```text
Using the uploaded motion study, reference panel and character master as the exact design source,
draw a clean sprite sheet of Tokino Mary seen from directly BEHIND (back view, camera slightly above),
in the same chibi SD proportions, line art and soft cel shading as the motion study.
Canvas: landscape 1536x1024, pure flat white background (#FFFFFF).
Row 1 (top third): 8 frames of a back-view running cycle, left to right, evenly spaced, not touching.
Row 2 (middle third): 8 frames of a back-view running cycle while holding her teddy bear out straight FORWARD with both hands at head height, so the bear's ears peek above her shoulder; the bear must NOT stick out sideways. Evenly spaced, not touching.
Row 3 (bottom third): 1 standing back-view pose, centered.
In row 1 the character hugs her teddy bear against her chest. Keep her long hair and the black ribbon tails close to her body.
Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames; nothing may overlap a neighbouring frame.
Keep every frame the same scale and the same foot baseline. Keep costume, hair and prop identical to the references:
very long wavy blonde hair with a black-and-teal ribbon and a gold button hair clip, black gothic lolita dress with white frills,
teal bows and a large black bow with long ribbon tails at the back, black-and-white striped socks, black shoes,
brown teddy bear with an eye patch and a teal bow.
Do NOT draw any text, labels, titles, borders, grid lines, cell boxes, floor shadows, dust, sparkles, motion lines,
projectiles or magic effects. Do not crop any part of the character or prop.
```

## 5. 저장 위치

생성된 이미지를 아래 경로와 파일명 그대로 저장합니다. 이름이 다르면 다음 단계(P01-T02) 검사에서 "파일 없음"으로 실패합니다.

| 캐릭터 | 저장 경로 |
| --- | --- |
| Aokumo Rin | `assets/character/reference/squad/aokumo-rin-back-motion.png` |
| Shizuki Toa | `assets/character/reference/squad/shizuki-toa-back-motion.png` |
| Cogane Rang | `assets/character/reference/squad/cogane-rang-back-motion.png` |
| Hanayo Hiyori | `assets/character/reference/squad/hanayo-hiyori-back-motion.png` |
| Tokino Mary | `assets/character/reference/squad/tokino-mary-back-motion.png` |

## 6. 승인 체크리스트

- [ ] 1536×1024, 순백 배경, 글자·테두리·그림자·이펙트 없음
- [ ] 1행 8포즈가 모두 뒷모습 달리기이고, 다리가 번갈아 나오는 자연스러운 순서
- [ ] 2행 8포즈가 모두 뒷모습이며, 소품을 앞으로 겨눔
- [ ] 3행에 서 있는 뒷모습 1장
- [ ] 머리색·머리 모양·장식·의상·소품이 원본과 같음(원본에 없는 무기나 장식 없음)
- [ ] 포즈끼리 닿지 않고, 그림 일부가 캔버스 밖으로 잘리지 않음
- [ ] 17포즈의 크기와 발 높이가 비슷함

## 7. 다시 생성하는 요령

- **부분 수정**: 전체를 다시 만들기보다, 같은 대화에서 고칠 곳만 요청합니다. 예: "Keep everything, but redraw frame 5 of row 2 so that both hands hold the broom forward."
- **회색 배경**: 배경이 회색이나 연한 색으로 나오면 "pure flat white #FFFFFF background, no shading on the background"를 다시 강조합니다.
- **포즈가 붙음**: 포즈끼리 붙어 있으면 "leave a clear white gap of at least 12 pixels between every frame"를 덧붙입니다.
- **원본과 다름**: 원본에 없는 장식이나 소품이 생기면 참조 패널 이미지를 다시 올리고 "match the BACK view in the reference panel exactly"를 요청합니다.
- **2행만 다시 그리기**(2026-11-27에 실제로 쓴 요청): "Keep rows 1 and 3 exactly as they are. Redraw only row 2 (8 frames): … points it straight FORWARD, away from the viewer into the distance … must NOT stick out sideways. Every frame must stay inside its own 1/8-width column with at least 24 pixels of pure white space between neighbouring frames." ChatGPT가 이미지를 두 장 주면 "Use the second image as the base."처럼 기준 이미지를 지정합니다.
- **ChatGPT 입력 팁**: 메시지 입력창에서 Enter를 누르면 바로 전송됩니다. 프롬프트를 붙여 넣을 때 줄바꿈 때문에 중간에 전송되지 않게, 한 줄로 붙여 넣거나 Shift+Enter로 줄을 바꿉니다.
- 예전에 이미지 생성 AI 초안이 포즈가 바뀌고 배경 찌꺼기가 남아 탈락한 적이 있습니다(`.memory/decisions/2026-10-26-rin-unified-motion.md`). 최종 판단은 반드시 원본과 나란히 놓고 비교해서 내립니다.

## 8. 다음 단계

다섯 장을 모두 5절 경로에 저장한 뒤, Claude에게 "T02 진행해줘" 또는 "current 보고 이어서 해줘"라고 말합니다. 그러면 규격 검사, 시각 검토, 캐릭터별 승인 기록(P01-T02)을 진행합니다.
