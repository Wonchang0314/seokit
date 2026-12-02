---
name: fde-trace
description: FDE 실습 구현 뒤 요구(DoD·근거 자료·설계 결정) → 모듈 → 코드(파일#심볼) → 테스트 → 화면(라우트)을 한 표로 잇고, 테스트를 실제로 실행해 행마다 통과·실패·테스트 없음을 붙인 analysis.md 를 만든다. 경로·심볼·테스트 이름은 디스크에서 검사하고, 실패는 숨기지 않는다. 트리거 — "/fde-trace", "추적표 만들어줘", "요구사항 다 구현됐는지 확인". fde-scaffold 뒤에 쓴다.
argument-hint: (선택) projectDir
---

# fde-trace — "이 요구는 어디서 어떻게 증명되나"

추적표는 **있는 그대로의 상태**를 보여 주는 표다. 덜 된 것을 된 것처럼 보이게 만드는 표가 아니다. 구현 전인 모듈은 구현 전으로, 테스트가 없는 요구는 테스트 없음으로 남긴다. 이 표의 숫자는 pitch 의 검증 슬라이드에 자동으로 실린다.

규격: `${CLAUDE_PLUGIN_ROOT}/references/schemas.md`(trace). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/trace.mjs`. 없으면 이 파일 기준 `../../`.

## 절차

### 1. 준비

`app/` 이 없으면 "`/fde-scaffold` 먼저" 라고 안내하고 멈춘다. 결정 기록과 스펙을 먼저 검사한다 — 낡은 규칙 ID 나 대체된 결정으로 행을 잇지 않기 위해서다.
```bash
node "$S/decisions.mjs" build <dir>
node "$S/spec.mjs" check <dir>
```
스펙의 규칙 ID(M1-2)가 테스트 이름에 있으면 그 규칙을 요구로 삼아 행을 만들 수 있다: `"req": { "rule": "M1-2" }`. 스크립트가 `spec/*.md` 규칙 표 첫 칸에 그 ID 가 있는지 검사한다. `req.evidence` 는 요약의 자료번호 전용이다.

### 2. 초안 (Claude)

코드를 읽어 `.fde/trace.json` 을 쓴다. 메인 컨텍스트에서 파일을 통째로 읽지 말고 `grep` 으로 찾는다.
- 규칙 함수: `grep -n "export function" app/src/rules/index.js`
- 테스트 이름: `grep -nE "test\(" tests/*.test.mjs`
- 화면 라우트: `app/src/modules/index.ts`. 라우트는 `#/m<번호>` 형식이다.

행을 만드는 기준:

| 반드시 행이 있어야 하는 것 | 행의 `req` | 비고 |
|---|---|---|
| judgment 결정마다 | `{ "decision": "D1" }` (관련 DoD 가 있으면 함께) | tests 에 그 결정의 RED/GREEN 테스트 |
| brief DoD 번호마다 | `{ "dod": 2 }` | screen 필수 (어느 화면에서 무엇을 보면 되나) |
| brief 모듈마다 | `module: 3` | 구현 전이면 placeholder 모듈 파일을 code 로, `noTestWhy` 에 이유 |

- `code` 는 `파일#심볼` 형식이다. 심볼은 그 파일 안에 실제로 있어야 한다.
- `tests` 는 `테스트파일::테스트 이름 전체` 형식이다.
- 테스트가 없는 행은 `noTestWhy` 에 **사실**을 쓴다. 예: "오늘 범위 밖(체크인 notToday)", "D3 임시 결정 대기".

### 3. 실행

```bash
node "$S/trace.mjs" <dir>
```
검증 오류(없는 파일·심볼·테스트, 빠진 DoD·모듈·결정)가 나오면 **trace.json 을 사실에 맞게** 고친다. 오류를 없애려고 코드에 빈 심볼을 만들거나 테스트 이름만 맞추지 않는다.

이 명령은 테스트를 실제로 실행하고 결과를 `trace.json` 의 `run` 과 `analysis.md` 에 남긴다. 실패한 테스트는 고치지 말고 그대로 둔다. 고칠 일은 `tdd`·`review-loop` 로 하고, 고친 뒤 이 명령을 다시 돌린다.

### 4. 기록

```bash
node "$S/fde-ledger.mjs" set <dir> trace done --file analysis.md
```
장부는 trace.json 을 다시 검사한다. 테스트 실행 기록(`run`)이 없으면 거부한다.

### 5. 마무리

사용자에게 다음을 알린다.
- 행 수, 통과·실패·테스트 없음 수
- 실패한 행 ID
- 테스트 없이 남은 DoD
- 임시 결정 위에 선 행

`/fde-handoff` 로 게시판의 진행 중 줄을 갱신한다. 실패 행이 있으면 다음 한 걸음에 적는다.
