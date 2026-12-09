# 과제 폴더 규격 — 문서 셋의 역할

## 무엇이 어디에 있나 (정본은 하나씩)

| 알고 싶은 것 | 정본 | 쓰는 스킬 | 검사 |
|---|---|---|---|
| **무엇을 위해** 하나 — 고객 문제·업무 흐름·완료 기준·범위 경계·원칙 | `FRAME.md` | fde-frame | `frame.mjs check` |
| 이 모듈은 **지금** 어떻게 동작하나 | `spec/module-N-<이름>.md` | fde-spec | `spec.mjs check` · 완료 전 `spec.mjs tests` |
| **왜** 그렇게 정했나, 무엇을 버렸나 | `decisions/NNNN-<slug>.md` | fde-decision | `decisions.mjs check` |
| **지금** 무엇이 진행 중이고 다음은 무엇인가 | `HANDOFF.md` | fde-handoff | `handoff.mjs check` |
| 발표 슬라이드 | `.fde/pitch.json` → `pitch/index.html` · `pitch/script.md`(대본) | fde-pitch | `pitch.mjs check` |

같은 사실을 두 곳에 쓰지 않는다. 다른 문서의 내용이 필요하면 경로나 id 로 가리킨다.
- FRAME 은 고칠 때 버전을 올리고(`frame.mjs bump`) 변경 기록에 이유 한 줄. 옛 내용은 본문에 남기지 않는다. HANDOFF 는 `나침반:` 줄에 버전과 문제 한 줄만 가리킨다.
- 모듈의 단계(합의·구현·검증·완료)는 장부 없이 파일에서 계산한다(`status.mjs`). 완료 표시는 스펙 제목 아래 `완료: 날짜` 한 줄이고 `spec.mjs done` 만 쓴다.
- 스펙은 이유를 쓰지 않고 결정 id 를 가리킨다. 옛 설계를 남기지 않는다.
- 결정 기록은 지우지 않는다. 뒤집히면 새 기록이 `supersedes` 로 가리키고 옛 기록은 `status: 대체됨`.
- HANDOFF 는 60줄 안. 끝난 일은 `HANDOFF-log.md`, 사용자 문장은 결정 기록.
- `.fde/decisions.json` 은 `decisions.mjs build` 의 생성물이다. 손으로 고치지 않는다. pitch 는 `loadDecisions` 로 md 를 직접 읽고, `decisions/` 가 없는 옛 과제만 이 json 을 읽는다.
- `fde-brief` 는 대화에 요약을 쓸 뿐 과제 폴더에 파일을 만들지 않는다(요청하면 `notes/요약-*.md`).

## 위치

```
<projectDir>/
  FRAME.md                        # fde-frame
  HANDOFF.md  HANDOFF-log.md      # fde-handoff
  spec/module-N-<이름>.md          # fde-spec
  decisions/NNNN-<slug>.md        # fde-decision
  notes/요약-<자료>.md             # fde-brief (저장을 요청했을 때만)
  .fde/
    decisions.json                # 생성물 (decisions.mjs build)
    pitch.json  brand.json        # fde-pitch 원본 · 고객 색·로고(선택)
    pitch-fit.json                # 넘침 검사 기록
  pitch/index.html  script.md     # fde-pitch 결과 · 대본(말할 것 · 질문 대비 · 근거)
```

**순서를 강제하지 않는다.** 단계 장부와 게이트는 없다(2026-12 에 뺌). 각 스킬은 필요한 입력 파일이 없을 때만 멈추고 무엇을 먼저 하면 되는지 안내한다. 옛 과제의 `.fde/ledger.json`·`brief.json` 은 남아 있어도 아무 스킬도 읽지 않는다.

## 명령

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"
node "$S/status.mjs"    <dir>        # 지금 어디, 다음 무엇 (fde 지휘자)
node "$S/frame.mjs"     new   <dir> --title "..."
node "$S/frame.mjs"     check <dir>
node "$S/frame.mjs"     bump  <dir> --reason "..."
node "$S/decisions.mjs" new   <dir> --title "..." --kind policy --module M1 [--status 임시]
node "$S/decisions.mjs" build <dir>        # 검사 + .fde/decisions.json 생성
node "$S/spec.mjs"      new   <dir> --no 1 --name 수집
node "$S/spec.mjs"      check <dir>
node "$S/spec.mjs"      tests <dir> [spec/파일.md]   # 모듈 완료 전: 규칙마다 테스트
node "$S/spec.mjs"      done  <dir> spec/파일.md     # tests 통과 시 완료 표시
node "$S/handoff.mjs"   init  <dir> --title "..."
node "$S/handoff.mjs"   check <dir>
node "$S/handoff.mjs"   session <dir> --slug <이름>   # 일회용 세션 넘김 문서 경로 (OS 임시 폴더)
node "$S/pitch.mjs"     init  <dir> [customer|internal]   # 빈 틀 .fde/pitch.json
node "$S/pitch.mjs"           <dir>        # 검사 → pitch/index.html + pitch/script.md
node "$S/pitch-fit.mjs"       <dir>        # 넘침 검사 (headless Chrome)
node "$S/pitch.mjs"     check <dir>
```
