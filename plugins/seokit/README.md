# seokit

**코드에서 되살릴 수 없는 것만 내가 정한 모양으로 남기는** 플러그인. 결정의 이유와 버린 대안은 ADR 로, 구현한 시스템의 멘탈 모델은 C4 그림으로, 지금 진행 상태는 HANDOFF 게시판으로 남긴다. 발표 자료와 코드·테스트·화면 작성 가이드도 함께 들어 있다.

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit@seokit
```

스크립트는 Node 18+ 만 쓴다(의존성 없음). 슬라이드 넘침 검사(`pitch-fit.mjs`)는 Chrome·Edge·Chromium 중 하나가 필요하다(`CHROME_PATH` 로 지정 가능).

## 기록 셋

| 알고 싶은 것 | 정본 | 스킬 |
|---|---|---|
| **왜** 그렇게 정했나 | `docs/adr/NNNN-<slug>.md` — 상태 · 날짜 · 맥락 · 결정(사용자 문장 그대로) · 결과 · 검토한 대안 · 다시 볼 때(예상 · 확신 · 다시 볼 조건). 목록은 `docs/adr/README.md` 표 | `/adr` |
| 시스템이 **어떻게 생겼나** | `docs/architecture/c4-1-context.md` · `c4-2-container.md` · `c4-3-component.md` — 레벨마다 Mermaid 그림 하나와 요소 표 하나, 레벨 4 는 그리지 않음 | `/c4` |
| **지금** 무엇이 진행 중인가 | `HANDOFF.md` — 60줄 안의 게시판. 진행 중 · 다음 한 걸음 · 막힌 것 · 최근 결정 · 읽을 곳. 끝난 일은 `HANDOFF-log.md` | `/handoff` |

같은 사실을 두 곳에 쓰지 않고 경로·ADR 번호로 가리킨다. 형식은 [growth-assistant](https://github.com/Wonchang0314/growth-assistant) 의 `docs/adr/`·`docs/architecture/` 를 따랐다.

## 그 밖의 스킬

| 스킬 | 하는 일 |
|---|---|
| pitch | `pitch/index.html` · `pitch/script.md` · `pitch/presenter.html` — 청중별 고정 틀(고객사용 · 내부 검토용)의 5초 슬라이드와 대본, 발표자 화면(`pitch-serve.mjs` 로 띄움). 결정 장은 `docs/adr/` 의 사용자 문장을 그대로 싣는다 |
| writing-tests | 테스트 쓰는 법(순서 · 잡는 고장 · 진짜 코드) |
| writing-code | 코드 쓰는 법(범위 · 구조 · 근본 원인 · TypeScript · React) |
| writing-ui | 로딩·비동기 상태와 레이아웃 밀림, 사내 시스템 UI 기본값과 시연 전 점검 목록 |

## 세션 규칙

설치하면 모든 세션 시작 때 `rules.md` 가 컨텍스트에 들어간다(SessionStart 훅, 이것이 유일한 훅). 기록 규칙(언제 무엇을 남기나, 무엇이 바뀌면 어느 기록을 보나)과 끝의 기준(typecheck · lint · test 통과, 돌리지 않은 검사를 통과했다고 하지 않음) 두 묶음이다.

## 설계 원칙

- **사건이 생겼을 때만, 짧게.** 결정을 내렸을 때, 구조가 바뀌었을 때, 작업이 끝나거나 막혔을 때만 쓴다. 전부 남기려는 기록 시스템은 쓰이지 않게 된다.
- **사용자의 결정은 사용자의 말로.** ADR 의 `>` 인용은 사용자가 한 말 그대로다. Claude 는 맥락을 정리할 수 있지만 이유를 대신 쓰지 않는다. 슬라이드의 결정 장도 이 문장을 렌더러가 직접 넣는다.
- **가장 값진 칸은 버린 대안.** 코드는 무엇을 골랐는지만 보여 준다. 대안이 없었던 작은 규칙은 ADR 이 아니라 코드·테스트에 둔다.
- **결정은 고치지 않고 대체한다.** 채택된 ADR 본문은 그대로 두고, 새 ADR 이 `- 대체: ADR-0003` 으로 가리키며 옛 ADR 은 상태만 `대체됨(ADR-0007)` 이 된다.
- **그림은 코드에서 확인한 것만.** C4 는 진입점·설정·외부 호출·import 방향에서 찾은 것만 그린다. 지금 코드와 다른 그림은 없는 것보다 나쁘다.
- **모양은 스크립트, 내용은 모델.** 모델은 md·JSON 을 쓰고 검사·렌더는 스크립트가 한다.

## 스크립트

| 파일 | 역할 |
|---|---|
| `adr.mjs` | ADR `new` · `check`(빈칸 · 사용자 문장 · 대안 · 다시 볼 조건 · 대체 관계 양쪽 · README 표) · `index`(README 표 다시 쓰기) · `loadDecisions`(pitch 입구) |
| `handoff.mjs` | 게시판 `init` · `check`(길이 · 인용 · 경로 · 대체된 ADR 참조) · `session`(일회용 넘김 경로) |
| `pitch.mjs` | 슬라이드 `init <dir> [customer\|internal]`(빈 틀) · 검증 → `pitch/index.html` + `script.md` + `presenter.html` · `check` · `reader`(맥락 없는 독자 꾸러미) |
| `pitch-data.mjs` | 슬라이드 수치: CSV 의 파일·열·집계 → 값 |
| `pitch-fit.mjs` | headless Chrome 으로 장마다 넘침·작은 글자·겹침 측정 + 한국어 줄바꿈 점검 |
| `pitch-serve.mjs` · `pitch-presenter.mjs` | 발표자 화면 서버와 렌더 |

규격: `references/pitch-schema.md`. 사내 시스템 UI: `references/internal-ui-defaults.md` · `references/internal-ui-checks.md` · `templates/internal-ui/tokens.css`(`scripts/ui-tokens.test.mjs` 가 대비와 팔레트 제거를 잰다).

## 테스트

```bash
node --test 'plugins/seokit/scripts/*.test.mjs' 'plugins/seokit/hooks/*.test.mjs'
./scripts/eval.sh --runs 1 --ablation none   # 스킬 평가 케이스
```

## 바뀐 것 (2026-12-11)

FDE(컨설팅 + 개발) 과제 진행 흐름을 걷어내고, 기록 스킬만 남겼다(seokit `docs/adr/0005`).

- 뺀 것: `fde`(지휘자) · `fde-brief` · `fde-frame` · `fde-spec` · `fde-report`, 스크립트 `status`·`frame`·`spec`·`report`, `references/layout.md`·`report-standard.md`, `disabled/api-scaffold`, 세션 규칙의 결정 요청 양식·브리핑 양식.
- 이름을 바꾼 것: `fde-decision` → `adr`(형식을 growth-assistant 의 ADR 로 바꾸고 `docs/adr/` 에 둔다), `fde-handoff` → `handoff`(FRAME 줄·고객 확인 대기 절을 뺌), `fde-pitch` → `pitch`.
- 더한 것: `c4`.
- 그대로: `writing-code` · `writing-tests` · `writing-ui`.
- 옛 과제: `docs/adr/` 가 없으면 pitch 는 옛 `.fde/decisions.json` 을 그대로 읽는다. 옛 `decisions/*.md` 는 읽지 않는다 — 계속 쓰려면 `docs/adr/` 형식으로 옮긴다. `pitch.json` 의 schema 이름 `fde-pitch/4` 와 `.fde/` 위치는 이미 쓴 파일과 맞추려고 그대로 둔다.
