---
name: fde
description: FDE 실습 현재 위치 안내. HANDOFF.md(진행 중 작업·다음 한 걸음), 결정·스펙·HANDOFF 검사, 임시 결정을 읽어 지금 어디에 있고 무엇을 하면 되는지 다섯 줄 안팎으로 보여 준다. 읽기 전용 — 파일을 바꾸지 않는다. 트리거 — "/fde", "지금 뭐 해야 해", "어디까지 했지", "다음 단계", 새 세션을 시작했을 때.
argument-hint: (선택) projectDir
---

# fde — 지금 어디, 다음 무엇

읽기 전용이다. 파일을 고치거나 다른 스킬을 대신 실행하지 않는다.

스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/`(없으면 이 파일 기준 `../../scripts/`). 아래에서 `$S` 는 그 폴더다.

## 절차

1. **과제 찾기.** 인자가 있으면 그 폴더. 없으면:
   ```bash
   find . -maxdepth 4 \( -name HANDOFF.md -o -type d -name decisions -o -type d -name spec \) -not -path '*/node_modules/*' 2>/dev/null
   ```
   찾은 것의 부모 폴더가 과제 폴더다. 없으면 "자료를 받았으면 `/fde-brief <자료>` 로 요약부터, 작업을 시작했으면 `/fde-handoff` 로 게시판부터" 하고 끝낸다. 여럿이면 최근에 바뀐 것을 쓰고 나머지는 한 줄로.

2. **읽기.** 진행 중 작업은 HANDOFF 가 정본이다.
   ```bash
   cat <dir>/HANDOFF.md
   node "$S/handoff.mjs" check <dir>
   node "$S/decisions.mjs" check <dir>
   node "$S/spec.mjs" check <dir>
   ```
   검사 명령은 실패해도 멈추지 않는다 — 실패 내용 자체가 안내할 거리다.

3. **보여 주기.** 다섯 줄 안팎.
   - 과제 이름(HANDOFF 제목), 문서 셋 한 줄: `스펙 3 · 결정 5(임시 1) · 발표 ○` (`pitch/index.html` 이 있으면 ✅)
   - **진행 중**: HANDOFF 의 진행 중 줄을 그대로(많으면 셋까지).
   - **다음**: HANDOFF 의 다음 한 걸음. 비어 있으면 검사 실패 중 가장 앞의 것.
   - 임시 결정이 있으면 id 와 확정 조건.
   - 검사 실패가 있으면 한 줄로: 예 "HANDOFF 가 80줄 — `/fde-handoff` 로 줄이기", "spec/module-2 규칙 M2-4 가 흐름도에 없음 — `/fde-spec 2`".
   - HANDOFF 가 없으면 "`/fde-handoff` 로 게시판부터".

4. 사용자가 "그거 해줘"라고 하면 해당 스킬을 실행한다. 스스로 시작하지는 않는다.

## 스킬 지도

| 언제 | 스킬 |
|---|---|
| 자료를 받았을 때 ("요약 정리해줘") | `/fde-brief` |
| 모듈 동작을 정리·변경할 때 | `/fde-spec` |
| 사용자가 무언가를 정했을 때 | `/fde-decision` |
| 작업이 끝나거나 세션을 나눌 때 | `/fde-handoff` |
| 발표할 때 | `/fde-pitch` |
