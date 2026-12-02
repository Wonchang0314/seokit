# 과제 폴더 규격 — 문서 셋의 역할과 장부

## 무엇이 어디에 있나 (정본은 하나씩)

| 알고 싶은 것 | 정본 | 쓰는 스킬 | 검사 |
|---|---|---|---|
| 이 모듈은 **지금** 어떻게 동작하나 | `spec/module-N-<이름>.md` | fde-spec | `spec.mjs check` |
| **왜** 그렇게 정했나, 무엇을 버렸나 | `decisions/NNNN-<slug>.md` | fde-decision | `decisions.mjs check` |
| **지금** 무엇이 진행 중이고 다음은 무엇인가 | `HANDOFF.md` | fde-handoff | `handoff.mjs check` |
| 산출물 단계(brief·scaffold·trace·pitch)가 끝났나 | `.fde/ledger.json` | 각 스킬 | `fde-ledger.mjs set … done` |

같은 사실을 두 곳에 쓰지 않는다. 다른 문서의 내용이 필요하면 경로나 id 로 가리킨다.
- 스펙은 이유를 쓰지 않고 결정 id 를 가리킨다. 옛 설계를 남기지 않는다.
- 결정 기록은 지우지 않는다. 뒤집히면 새 기록이 `supersedes` 로 가리키고 옛 기록은 `status: 대체됨`.
- HANDOFF 는 60줄 안. 끝난 일은 `HANDOFF-log.md`, 사용자 문장은 결정 기록.
- `.fde/decisions.json` 은 `decisions.mjs build` 의 생성물이다. 손으로 고치지 않는다. scaffold·trace·pitch 는 `loadDecisions` 로 md 를 직접 읽고, `decisions/` 가 없는 옛 과제만 이 json 을 읽는다.

## 위치

```
<projectDir>/                     # 기본: submissions/<학습자 관리번호>/<실습번호>-<slug>/
  HANDOFF.md  HANDOFF-log.md      # fde-handoff
  spec/module-N-<이름>.md          # fde-spec
  decisions/NNNN-<slug>.md        # fde-decision
  .fde/
    source.md                     # 원본 실습 문서 사본 (수정 금지)
    ledger.json                   # 장부
    brief.json  brief.html        # fde-brief
    decisions.json                # 생성물 (decisions.mjs build)
    trace.json  pitch.json        # fde-trace · fde-pitch 원본 JSON
  app/ seed/ tests/ verify.mjs    # fde-scaffold 이후 구현물
  analysis.md
  pitch/index.html pitch/memo.html
```

## 장부

단계: `brief` · `scaffold` · `trace` · `pitch`. 상태: `pending` → `draft` → `done`.

**순서를 강제하지 않는다.** 실제 작업은 모듈마다 설계·구현·확인이 겹쳐 돌기 때문에, 단계 게이트는 진행 상황과 자주 어긋났다(2026-12, 00023). 각 스킬은 필요한 입력 파일이 없을 때만 멈추고 무엇을 먼저 하면 되는지 안내한다. `next` 는 아직 done 이 아닌 첫 단계를 권할 뿐이다.

## 기록 전 재검사

`set <dir> <stage> done` 은 장부가 그 단계 산출물을 **직접 다시 검사**해 통과할 때만 기록된다(`HARD_CHECKS`). 상태만 바꿔 넘어갈 수 없다.

| 단계 | 재검사 |
|---|---|
| brief | `validateBrief` |
| scaffold | `scaffold.mjs check` (파일·경계값 fixture·개인정보·seed·RED 목록) |
| trace | `trace.json` 검증, 테스트 실행 기록(`run`) 존재, `analysis.md` 존재 |
| pitch | `pitch.json` → `validatePitch` (추적표·결정 기록과 대조) |

## 명령

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"
node "$S/fde-ledger.mjs" init   <dir> --id 00017 --title "..." --source <실습.md>
node "$S/fde-ledger.mjs" set    <dir> <stage> <status> --file <산출물 경로>   # exit 2 = 재검사 실패
node "$S/fde-ledger.mjs" status <dir>
node "$S/fde-ledger.mjs" next   <dir>

node "$S/decisions.mjs" new   <dir> --title "..." --kind policy --module M1 [--status 임시]
node "$S/decisions.mjs" build <dir>        # 검사 + .fde/decisions.json 생성
node "$S/spec.mjs"      new   <dir> --no 1 --name 수집
node "$S/spec.mjs"      check <dir>
node "$S/handoff.mjs"   init  <dir> --title "..."
node "$S/handoff.mjs"   check <dir>
node "$S/handoff.mjs"   session <dir> --slug <이름>   # 일회용 세션 넘김 문서 경로 (OS 임시 폴더)
```

옛 장부(`fde-ledger/1`, checkin·decide·checkout·defend 단계)는 그대로 읽힌다. 없어진 단계는 무시된다.
