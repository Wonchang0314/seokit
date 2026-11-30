---
name: fde-pitch
description: FDE 실습 제출용 PT. 고정 순서(문제 → 근거 → 결정 → 데모 → 검증 → 위험 → 요청)의 HTML 슬라이드(pitch/index.html)와 1쪽 품의서(pitch/memo.html)를 만든다. 요점마다 출처(자료번호·결정·추적 행·DoD·추정)를 달고, 결정 슬라이드는 decisions.json 의 학습자 문장을 한 글자도 바꾸지 않고 인용한다. 검증 통계·임시 결정·실패 테스트·수용 상태는 렌더러가 직접 넣어 발표자가 뺄 수 없다. 트리거 — "/fde-pitch", "PT 만들어줘", "품의서", "발표 자료". trace·오늘 checkout 이 있어야 실행된다.
argument-hint: (선택) 청중 예: 재경팀장
---

# fde-pitch — 학습자의 판단을 고객의 결정으로

PT 의 목적은 **고객이 무엇을 결정할지**를 끌어내는 것이다. 기능 자랑이 목적이 아니다. 재료는 이미 만든 산출물(brief·decisions·analysis·checkout·defend)이고, 새 주장을 만들지 않는다.

규격: `${CLAUDE_PLUGIN_ROOT}/references/schemas.md`(pitch). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/pitch.mjs`. 없으면 이 파일 기준 `../../`.

## 절차

### 1. 게이트

```bash
node "$S/fde-ledger.mjs" require <dir> pitch
```
trace 와 **오늘** checkout 이 있어야 한다. 막히면 빠진 단계를 안내하고 멈춘다. decide 는 선택이다. 결정 기록이 없으면 decision 슬라이드는 `quotes` 없이 요점과 `source` 로만 쓰고, 학습자 문장을 인용한 것처럼 꾸미지 않는다.

### 2. 초안 (Claude)

`.fde/pitch.json` 을 쓴다. 청중 기본값은 고객 실무 책임자다(brief 의 회사·담당 역할). 슬라이드 7장 안팎으로, 순서는 고정이다.

| 순서 | kind | 재료 | 규칙 |
|---|---|---|---|
| 1 | problem | brief `story.problem`, conflicts | 고객의 말로. 코드 용어 금지 |
| 2 | evidence | brief evidence(원본 대조 결과 포함), DoD | 요점마다 자료번호 |
| 3 | decision | decisions.json | `quotes[].text` = 그 결정의 `why` **원문 그대로**. 확정 결정은 전부 인용 |
| 4 | demo | trace 의 `screen.route` | 고객이 따라 할 단계 2개 이상(`do` → `see`). 배포 URL 이 있으면 `demo.url` |
| 5 | verify | (렌더러가 analysis 통계를 자동 삽입) | 요점은 무엇을 어떤 경계값으로 증명했는지만 |
| 6 | risk | (렌더러가 임시 결정·실패 테스트·수용 상태를 자동 삽입) | 요점에는 대안·완화책 |
| 7 | ask | brief openQuestions, 임시 결정의 unblockBy, checkout 재합의 | `asks[]` = 무엇 · 누구 · 기한 |

- 요점은 70자 이내, 슬라이드당 5개 이하로 쓰고, 모두 `source` 를 단다(`00002`·`D1`·`T1`·`DOD2`·`추정`). 숫자가 원천에 없으면 `추정` 이라고 쓴다.
- 발표자 메모(`notes`)에는 defend 에서 weak 였던 질문과 그 보강 내용을 넣는다. 슬라이드에서 N 키로 펼친다.
- `memo`(품의서): 제목 · 배경 · 제안 · 기대효과(1~4, 출처) · 비용·전제 · 위험 · 요청 결정(무엇·누구·기한). 한 칸은 140자 이내다. A4 한 쪽에 들어가야 한다.

### 3. 렌더와 확인

```bash
node "$S/pitch.mjs" <dir>
```
- 인용 불일치가 나오면 **슬라이드 쪽을 원문에 맞춘다.** 학습자 문장이 발표용으로 어색하면 학습자에게 decide 에서 고칠지 묻는다. Claude 가 다듬어 인용하지 않는다.
- 렌더 후 `pitch/index.html` 과 `pitch/memo.html` 을 정적 서버로 내장 브라우저에 띄운다. 결정·검증·위험 슬라이드와 품의서를 스크린샷으로 확인한다(넘침·잘림·다크 모드).
- 슬라이드는 ←/→ 로 넘긴다. 주소에 `#3` 처럼 번호를 붙이면 그 슬라이드로 바로 간다. P 로 인쇄(PDF)한다.

### 4. 기록

```bash
node "$S/fde-ledger.mjs" set <dir> pitch done --file pitch/index.html --file pitch/memo.html
```

### 5. 마무리

사용자에게 다음을 알린다.
- 두 파일 링크
- 요청 결정 목록
- 자동 노출된 위험 수(임시 결정·실패 테스트)

리허설이 필요하면 `/fde-defend` 를 다시 돌리라고 안내한다. 공개 배포나 고객 전송은 사용자가 요청할 때만 한다.
