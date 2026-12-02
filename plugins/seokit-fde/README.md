# seokit-fde

FDE 실습 과제를 진행하면서 **"지금 어떻게 동작하나 · 왜 그렇게 정했나 · 지금 무엇이 진행 중인가"** 를 각각 한 곳에만 적게 만드는 플러그인.

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit-fde@frontend-development-plugin
```

스크립트는 Node 18+ 만 쓴다(의존성 없음). `fde-scaffold` 가 만드는 과제 프로젝트는 pnpm 이 필요하고(Node ^22.18 · ^24.11 · 26 이상) `pnpm install` 로 React·Base UI·Vite+·`@faker-js/faker`·`wrangler` 를 받는다.

## 문서 셋

| 알고 싶은 것 | 정본 | 스킬 |
|---|---|---|
| 이 모듈은 **지금** 어떻게 동작하나 | `spec/module-N-<이름>.md` — 목적 · 규칙 표(M1-2) · Mermaid 흐름도 · 화면 · 시험 | `/fde-spec` |
| **왜** 그렇게 정했나 | `decisions/NNNN-<slug>.md` — ADR 형식, 한 파일에 결정 하나, 사용자 문장 그대로 | `/fde-decision` |
| **지금** 무엇이 진행 중인가 | `HANDOFF.md` — 60줄 안의 게시판. 진행 중 작업 · 다음 한 걸음 · 막힌 것 | `/fde-handoff` |

같은 사실을 두 곳에 쓰지 않고 경로·id 로 가리킨다. 그래야 한쪽만 고쳐 다른 쪽이 낡는 일이 없다.

## 흐름

```
과제 받음   /fde-brief
모듈마다    /fde-spec ⇄ /fde-decision      (정하면 바로 기록, 기록하면 스펙을 맞춤)
구현        /fde-scaffold ──▶ tdd · review-loop ──▶ /fde-trace
수시로      /fde-handoff                    (작업이 끝나거나 세션을 나눌 때)
제출일      /fde-pitch
언제든      /fde                            (지금 어디, 다음 무엇)
```

순서는 강제하지 않는다. 각 스킬은 필요한 입력 파일이 없을 때만 멈추고 먼저 할 일을 안내한다.

| 스킬 | 산출물 |
|---|---|
| fde-brief | `.fde/brief.html` — 실습 문서를 초보자용 한 장으로, 원천 자료와 대조 |
| fde-spec | `spec/module-N-<이름>.md` |
| fde-decision | `decisions/NNNN-<slug>.md` → `.fde/decisions.json`(생성물) |
| fde-handoff | `HANDOFF.md` · `HANDOFF-log.md` · 일회용 세션 넘김 문서(OS 임시 폴더) |
| fde-scaffold | `app/` `seed/` `tests/` `verify.mjs` (React SPA + Base UI, pnpm + Vite+, 브라우저 저장, Workers 정적 배포, RED 목록) |
| fde-trace | `analysis.md` (요구 → 모듈 → 코드 → 테스트 → 화면) |
| fde-pitch | `pitch/index.html` 슬라이드 + `pitch/memo.html` 1쪽 품의서 |
| fde | 읽기 전용 안내 |

## 설계 원칙

- **사용자의 결정은 사용자의 말로.** 결정 기록의 `>` 인용은 사용자가 한 말 그대로다. Claude 는 맥락을 정리할 수 있지만 이유를 대신 쓰지 않는다. pitch 는 이 문장과 한 글자라도 다른 인용을 거부한다.
- **기록할 결정만 기록.** 되돌리기 어렵고 · 맥락 없이 보면 이상하고 · 진짜 대안이 있었던 것만. 나머지는 스펙의 규칙 한 줄이다.
- **결정은 지우지 않고 대체한다.** 과제 폴더는 git 이 아닐 수 있고, 발표에서 "왜 바꿨나"를 설명해야 한다.
- **그림은 규칙과 함께 낡지 않게.** 스펙의 규칙 ID 는 흐름도 분기 이름과 테스트 이름에 같이 들어간다. `spec.mjs check` 가 규칙 ↔ 그림의 어긋남을, `fde-trace` 가 규칙 ↔ 테스트의 어긋남을 잡는다.
- **모양은 스크립트, 내용은 모델.** 모델은 md·JSON 을 쓰고 검사·렌더는 스크립트가 한다. 장부는 `done` 기록 전에 산출물을 직접 다시 검사한다(`HARD_CHECKS`).
- **숨길 수 없는 칸은 렌더러가 넣는다.** 임시 결정과 실패한 테스트는 앱 상단 띠·analysis·PT 위험 슬라이드·품의서에 자동으로 실린다.
- **시드 = 고정 경계값 + seed 고정 faker.** 판정이 갈리는 경계·예외 행은 손으로 쓴 fixture(행마다 무엇을 증명하는지 주석), 나머지 대량 행은 `@faker-js/faker` 의 `ko` 로케일 + `faker.seed(<실습번호>)`. 랜덤만으로는 경계값이 나온다는 보장이 없고, seed 를 고정하지 않으면 v1/v2 비교를 설명할 수 없다.
- **확인한 것만 확인.** 열어 보지 못한 원천 자료는 `미확인` 으로 표시한다.

## 스크립트

| 파일 | 역할 |
|---|---|
| `fde-ledger.mjs` | 장부 · 기록 전 재검사 · `next` |
| `decisions.mjs` | 결정 기록 `new` · `check` · `build`(→ `.fde/decisions.json`) · `loadDecisions` |
| `spec.mjs` | 모듈 스펙 `new` · `check`(규칙 ↔ 흐름도 · 결정 참조) |
| `handoff.mjs` | 게시판 `init` · `check`(길이 · 인용 · 경로 · 결정 참조) · `session`(일회용 넘김 경로) |
| `render.mjs` | brief 검증 → HTML |
| `scaffold.mjs` | `gen` 뼈대 생성(덮어쓰지 않음) · `check` 뼈대 검사 |
| `trace.mjs` | 추적표 검증 + 테스트 실제 실행(TAP) → `analysis.md` |
| `pitch.mjs` | PT 검증 → `pitch/index.html` · `pitch/memo.html` |

규격: `references/ledger.md`(문서 셋·장부), `references/brief-schema.md`, `references/source-notes-schema.md`, `references/schemas.md`.

## 테스트

```bash
node --test 'plugins/seokit-fde/scripts/*.test.mjs'
```

## 바뀐 것 (2026-12)

`fde-checkin` · `fde-checkout` · `fde-defend` · `fde-decide` 와 장부의 단계 게이트를 뺐다. 실습 00023 에서 결정이 HANDOFF 한 파일(300KB)에 쌓이고, 단계 게이트가 실제 진행(모듈마다 설계·구현이 겹침)과 어긋났기 때문이다. 결정은 `fde-decision`, 진행 상태는 `fde-handoff`, 모듈 정의는 `fde-spec` 이 맡는다. 옛 과제의 `.fde/decisions.json`·장부는 그대로 읽힌다.
