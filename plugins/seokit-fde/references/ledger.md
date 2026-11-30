# FDE 과제 장부 규격

모든 `fde-*` 스킬이 공유하는 단일 상태. **스킬은 시작할 때 게이트를 먼저 통과해야 하고, 끝날 때 상태를 기록한다.**

## 위치

```
<projectDir>/                     # 기본: submissions/<학습자 관리번호>/<실습번호>-<slug>/
  .fde/
    source.md                     # 원본 실습 문서 사본 (수정 금지)
    ledger.json                   # 이 장부
    brief.json  brief.html        # fde-brief
    checkin-YYYYMMDD.json/.html   # fde-checkin (날짜별)
    decisions.md                  # fde-decide
    checkout-YYYYMMDD.json/.html  # fde-checkout
    defend-YYYYMMDD.json/.md      # fde-defend
    trace.json  pitch.json        # fde-trace · fde-pitch 원본 JSON
  app/ seed/ tests/ verify.mjs    # fde-scaffold 이후 구현물 (package.json · wrangler.jsonc)
  analysis.md runbook.md submission.md
  pitch/index.html pitch/memo.html
```

## 단계와 게이트

| 단계 | 하루 단위 | 시작 전 필요 |
|---|---|---|
| brief | | — |
| checkin | ✓ | brief = done |
| decide (선택) | | 오늘 checkin = done. 학습자가 직접 부를 때만 |
| scaffold | | brief = done |
| trace | | scaffold = done |
| checkout | ✓ | 오늘 checkin = done |
| defend | ✓ | decide = done \| provisional |
| pitch | | trace, 오늘 checkout |

상태: `pending` → `draft`(작성 중) → `done`. `provisional` 은 decide 전용 "임시 결정" — defend 게이트를 통과하지만 이후 checkout·pitch 에 반드시 "임시 결정" 으로 노출한다.

## 기록 전 재검사 (모든 단계)

`set <dir> <stage> done` 은 장부가 그 단계 산출물을 **직접 다시 검사**해 통과할 때만 기록된다(`HARD_CHECKS`). 상태만 바꿔 넘어갈 수 없다.

| 단계 | 재검사 |
|---|---|
| brief | `validateBrief` |
| checkin | 오늘 `checkin-*.json` → `validateCheckin` |
| decide | `decisions.json` → `validateDecisions`, 그리고 기록하려는 상태가 실제 상태와 같은가(임시 결정을 done 으로 숨기지 않는다) |
| scaffold | `scaffold.mjs check` (파일·경계값 fixture·개인정보·seed·RED 목록) |
| trace | `trace.json` 검증, 테스트 실행 기록(`run`) 존재, `analysis.md` 존재 |
| checkout | 오늘 `checkout-*.json` → `validateCheckout` (오늘 체크인·결정과 대조) |
| defend | 오늘 `defend-*.json` → `validateDefend` |
| pitch | `pitch.json` → `validatePitch` (오늘 체크아웃·추적표·결정과 대조) |

`provisional` 은 decide 에서만 쓸 수 있다.

게이트 규칙의 단일 출처는 `scripts/fde-ledger.mjs` 의 `GATES`·`OPTIONAL` 이다. decide 를 하지 않았으면 이후 단계는 결정 없이 진행하고, 쓰다 만 결정은 쓰지 않는다(`usableDecisions`). 이 표와 다르면 스크립트가 옳다.

## 명령

```bash
L="${CLAUDE_PLUGIN_ROOT}/scripts/fde-ledger.mjs"
node "$L" init    <dir> --id 00017 --title "..." --source <실습.md>
node "$L" require <dir> <stage>          # exit 2 = 차단. 이유를 사용자에게 그대로 보여 주고 멈춘다
node "$L" set     <dir> <stage> <status> --file <산출물 경로>
node "$L" status  <dir>
node "$L" next    <dir>                  # 다음에 할 단계 (/fde 안내 스킬이 쓴다)
```

## 게이트에 막혔을 때

스킬은 **우회하지 않는다.** 차단 이유를 보여 주고, 어떤 스킬을 먼저 실행하면 되는지 한 줄로 안내한 뒤 멈춘다. 장부를 손으로 고쳐 통과시키지 않는다.
