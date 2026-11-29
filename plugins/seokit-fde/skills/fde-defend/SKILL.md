---
name: fde-defend
description: FDE 실습 결과를 피드백·발표 전에 방어하는 연습. Claude 가 고객 실무 책임자(업무·돈·마감·감사의 말)와 선임 FDE(근거·경계값·반증·재현성) 두 역할로 질문하고, 학습자가 자기 말로 답하면 pass/weak 로 판정한다. 모든 결정이 한 번 이상 공격받고, 임시 결정은 고객 쪽에서도 묻는다. 모범답안을 주지 않는다. 트리거 — "/fde-defend", "질문 연습", "발표 전에 털어줘". fde-decide 가 done 또는 provisional 이어야 실행된다.
argument-hint: (선택) 집중할 결정 ID 또는 주제
---

# fde-defend — 내 말로 버틸 수 있는가

이 단계에서 Claude 는 **질문자이자 판정자**다. 답을 대신 쓰거나, 답의 방향을 알려 주거나, 약한 답을 보강해 주지 않는다. 학습자가 막히면 답 대신 다시 볼 곳(자료번호·결정 ID·추적 행)만 가리킨다.

규격: `${CLAUDE_PLUGIN_ROOT}/references/schemas.md`(defend). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/defend.mjs`. 없으면 이 파일 기준 `../../`.

## 두 질문자

| 역할 | 관심 | 말투 | 금지 |
|---|---|---|---|
| 고객 실무 책임자 | 내 업무·마감·감사·돈이 어떻게 되나, 누가 무엇을 더 해야 하나, 틀리면 누가 책임지나 | 업무 용어. 코드·테스트·함수라는 말을 쓰지 않는다 | 기술 설명을 칭찬하기 |
| 선임 FDE | 근거가 그 말을 하나, 버린 안이 이기는 상황, 경계값, 반증 가능성, 재현성, 임시 결정의 위험 | 짧고 구체적 | 정답 힌트 |

## 절차

### 1. 게이트

```bash
node "$S/fde-ledger.mjs" require <dir> defend
```

### 2. 질문 은행 만들기 (Claude)

다음에서 질문을 6~10개 고른다. 역할마다 최소 2개다.

- `decisions.json`: 결정마다 최소 1개. `rejected`(버린 안 대변), `falsifier`(관찰 가능한가), `invariant`(경계값)에서 뽑는다.
- 임시 결정: 고객 실무 책임자 질문을 반드시 하나 넣는다. 예: "그 가정으로 이번 달 마감을 할 수 있나요?"
- brief `conflicts`(실습 문서와 원본이 다른 곳): "왜 실습 문서의 숫자가 아니라 이 숫자인가"
- 오늘 checkout: 미충족·재합의·수용 상태. "왜 아직 안 됐나요, 언제 되나요"
- trace: 실패 행, 테스트 없는 DoD

가장 약한 지점부터 묻는다. 질문 목록은 미리 보여 주지 않는다.

### 3. 문답

한 번에 1~2개 질문을 일반 메시지로 던지고(역할 표시), 학습자 답을 기다린다.
- 판정 기준: 질문에 **자료번호·숫자·관찰 가능한 조건** 중 하나로 직접 답했으면 `pass`, 아니면 `weak` 다. 고객 질문이면 "업무 말로 답했는가"도 본다.
- `weak` 이면 무엇이 빠졌는지 한 줄(`missing`)만 말하고 재답변 기회를 한 번 준다(`retry`). 재답변에도 Claude 는 답을 보여 주지 않는다.
- 답은 학습자 문장 그대로 기록한다(오탈자만 정리).

문답이 끝날 때마다 `.fde/defend-YYYYMMDD.json` 에 저장한다. 중간에 끊겨도 이어서 할 수 있다.

### 4. 보강 행동과 렌더

끝까지 `weak` 인 질문마다 `nextActions` 를 정한다. 무엇을 다시 보고 무엇을 고칠지는 **학습자에게 묻는다**. 결정 자체를 바꿔야 하면 `/fde-decide <ID>` 로 안내한다.

```bash
node "$S/defend.mjs" <dir>/.fde/defend-YYYYMMDD.json <dir>/.fde/defend-YYYYMMDD.md --decisions <dir>/.fde/decisions.json --brief <dir>/.fde/brief.json
node "$S/fde-ledger.mjs" set <dir> defend done --file .fde/defend-YYYYMMDD.md
```

### 5. 마무리

사용자에게 다음을 알린다.
- 통과 수 / 전체
- 가장 약했던 질문 1개
- 보강 행동

제출일이면 다음은 `/fde-pitch` 다. weak 로 끝난 질문은 pitch 의 발표자 메모 재료가 된다.
