---
name: fde-checkout
description: FDE 실습의 저녁 체크아웃. 아침 체크인 약속을 한 글자도 고치지 않은 채 완료 조건마다 결과와 증거 링크를 붙이고, 제출·수용·사용 상태를 나누고(응답이 없는 것은 수용이 아니다), 미충족이면 재합의(원래 약속·영향·선택지·추천·결정 기한)를, AI 의 완료 선언과 실제 결과의 대조를, 새로 안 사실과 그 때문에 달라진 다음 판단을 남긴다. Claude 는 증거를 모으고 판정·학습은 학습자가 쓴다. 트리거 — "/fde-checkout", "체크아웃 쓰자", "오늘 마무리". 오늘 체크인과 decide 가 있어야 실행된다.
argument-hint: (선택) 오늘 결과에 대한 거친 메모
---

# fde-checkout — 약속과 실제 결과를 맞춰 본다

원칙(체크인·체크아웃 교육 자료):
- 완료 조건마다 확인할 결과 링크를 붙인다.
- 제출과 수용을 구분한다. 침묵을 승인으로 기록하지 않는다.
- 처음 약속한 기한과 내용을 지우지 않는다. 바뀐 것은 재합의로 남기고, 받는 사람이 동의하기 전까지는 **제안** 상태다.
- AI 가 완료를 선언해도 완료 조건과 실제 결과를 대조한다.
- 새로 안 사실은 그 때문에 달라진 다음 판단과 함께 남긴다.
- 실제 종료 시각을 남긴다. 체크아웃은 퇴근 허가 절차가 아니다.

**역할 나눔:** Claude 는 증거를 모으고 빈칸을 묻는다. 결과 판정(충족·부분·미충족), 수용 상태, 재합의의 추천, 배운 것은 **학습자**가 쓴다.

규격: `${CLAUDE_PLUGIN_ROOT}/references/schemas.md`(checkout). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/render.mjs checkout`. 없으면 이 파일 기준 `../../`.

## 절차

### 1. 게이트

```bash
node "$S/fde-ledger.mjs" require <dir> checkout
```
오늘 체크인이 없으면 막힌다. 아침 약속 없이는 체크아웃도 없다. 오늘 체크아웃 JSON 이 이미 있으면 처음부터 다시 쓰지 않고 바뀐 칸만 고친다.

### 2. 증거 모으기 (Claude, 판정 없이)

오늘 `checkin-YYYYMMDD.json` 의 `done` 항목마다 증거 후보를 모은다.
- `git log --since=<오늘 0시> --stat`
- `npm run verify` 또는 `npm test` 결과
- `.fde/trace.json` 의 `run`(있으면)
- 바뀐 파일
- 화면 라우트

후보 표(완료 조건 · 증거 종류 `file|test|url|screen|command` · 위치 · 한 줄 메모)를 보여 준다. 이 단계에서 "충족" 같은 판정을 쓰지 않는다.

**AI 완료 선언 자기 대조:** 오늘 이 세션이나 서브에이전트가 "완료", "구현했다"고 말한 것을 찾는다. 각 말을 실제 결과(테스트·화면)와 대조해 `aiClaims` 후보로 올린다. 다르면 `match:false` 로 둔다. Claude 자신의 선언도 예외가 아니다.

### 3. 학습자 판정 받기

`AskUserQuestion` 으로 묻는다(한 번에 최대 4문항, 완료 조건이 많으면 나눠 묻는다).
1. 완료 조건마다 **충족 / 부분 / 미충족**. 부분·미충족이면 무엇이 모자란지(gap).
2. 전달 상태:
   - 누구에게 제출했나
   - 받은 사람의 **실제 답**이 있었나. 답이 없으면 `응답 없음` 이고, 읽음 표시도 수용이 아니다.
   - 결과가 실제 업무에 쓰였나
3. (부분·미충족이 있으면) 재합의. 유지·축소·연기·중단 중 2개 이상을 선택지로 보여 주되, **추천과 결정 기한은 학습자가 고른다.**
4. 오늘 새로 안 사실 하나와 **그래서 내일 무엇을 다르게 하나**. 바뀌는 것이 없다고 하면 "그럼 이 사실을 왜 기록하나"를 한 번 되묻는다.

decide 가 `provisional` 이면 임시 결정을 `provisional` 칸에 그대로 옮긴다. 이 칸은 검사 대상이라 뺄 수 없다.

### 4. 저장과 렌더

`.fde/checkout-YYYYMMDD.json` 에 쓴다.
- `promise` 와 `results[].done` 은 체크인 원문을 그대로 복사한다.
- 서술 칸은 80자 이내로 다듬는다.

```bash
node "$S/render.mjs" checkout <dir>/.fde/checkout-YYYYMMDD.json <dir>/.fde/checkout-YYYYMMDD.html \
  --checkin <dir>/.fde/checkin-YYYYMMDD.json --decisions <dir>/.fde/decisions.json --dir <dir>
```

실패 항목은 두 종류로 나눠 처리한다.
- **원칙 위반**: 약속 변경, 결과 누락, 침묵을 수용으로 처리, 재합의 없음, 임시 결정 누락, 증거 파일 없음. Claude 가 고쳐 쓰지 않고 학습자에게 해당 칸을 다시 묻는다.
- **길이·형식**: Claude 가 고친다.

### 5. 기록

```bash
node "$S/fde-ledger.mjs" set <dir> checkout done --file .fde/checkout-YYYYMMDD.html
```
HTML 을 내장 브라우저에서 띄운다. 사용자에게 다음을 알린다.
- 완료 조건 충족 수 / 전체
- 수용 상태
- 재합의가 있으면 결정 기한과 누가 정하는지

다음 단계는 `/fde-defend` 이다(18:00 피드백 전 연습).
