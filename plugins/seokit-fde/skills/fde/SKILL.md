---
name: fde
description: FDE 실습 하루 흐름 안내. 과제 장부(.fde/ledger.json)를 읽어 지금 어느 단계에 있는지, 다음에 실행할 fde-* 스킬과 이유, 막힌 단계의 선행 조건, 숨기면 안 되는 임시 결정을 짧게 보여 준다. 읽기 전용 — 장부를 바꾸지 않는다. 트리거 — "/fde", "지금 뭐 해야 해", "어디까지 했지", "다음 단계".
argument-hint: (선택) projectDir
---

# fde — 지금 어디, 다음 무엇

읽기 전용 안내 스킬이다. 장부를 고치거나 다른 단계를 대신 실행하지 않는다.

스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/fde-ledger.mjs` (없으면 이 파일 기준 `../../scripts/`).

## 절차

1. **과제 찾기.** 인자가 있으면 그 폴더를 쓴다. 없으면 현재 위치에서 찾는다.
   ```bash
   find . -path '*/.fde/ledger.json' -not -path '*/node_modules/*' 2>/dev/null
   ```
   - 없으면: "아직 과제 장부가 없습니다. `/fde-brief <실습 문서.md>` 로 시작하세요." 라고 안내하고 끝낸다.
   - 여럿이면: 최근에 수정된 것을 기본으로 쓰고, 나머지는 한 줄로 나열한다.

2. **상태와 다음 단계.**
   ```bash
   node "$S/fde-ledger.mjs" status <dir>
   node "$S/fde-ledger.mjs" next <dir>
   ```

3. **보여 주기.** 다섯 줄 안팎으로 정리한다.
   - 과제 번호·제목, 단계별 상태(✅ done · ⚠ provisional · ○ pending)를 한 줄 흐름으로 쓴다. 예: `brief ✅ → checkin ✅ → decide ⚠ → scaffold ○ …`
   - **다음:** `/fde-<stage>` 와 한 줄 이유(`next` 출력 그대로)
   - 임시 결정이 있으면 결정 ID 와 확정 조건(`.fde/decisions.json` 의 `provisional.unblockBy`)
   - 시간 힌트(로컬 시각 기준, 일정: 12–13 점심, 15–18 자율, 18–19 전원 피드백)
     - 17:00 이후인데 오늘 checkout 이 없으면: "18:00 피드백 전에 `/fde-checkout`"
     - 날짜가 바뀌었는데 오늘 checkin 이 없으면: "새 날 — `/fde-checkin` 부터"(checkout 은 오늘 체크인이 있어야 열린다. decide 는 선택이라 권하지 않는다)

4. 사용자가 "그거 해줘"라고 하면 해당 스킬을 실행한다. 스스로 다음 단계를 시작하지는 않는다.
