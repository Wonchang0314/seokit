# seokit

FDE 과제(컨설팅 + 개발)를 진행하면서 **"무엇을 위해 하나 · 지금 어떻게 동작하나 · 왜 그렇게 정했나 · 지금 무엇이 진행 중인가"** 를 각각 한 곳에만 적고, `/fde` 가 지금 위치와 다음 한 걸음을 말해 주는 플러그인.

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit@seokit
```

스크립트는 Node 18+ 만 쓴다(의존성 없음). 슬라이드 넘침 검사(`pitch-fit.mjs`)는 Chrome·Edge·Chromium 중 하나가 필요하다(`CHROME_PATH` 로 지정 가능).

## 세션 규칙 (모든 레포)

설치하면 모든 세션 시작 때 `rules.md` 가 컨텍스트에 들어간다(SessionStart 훅, 이것이 유일한 훅). 다섯 묶음이다.

- **시작** — FRAME.md 가 있으면 먼저 읽는다. 모르면 `/fde`.
- **질문** — 묻기 전에 FRAME 원칙·결정 기록을 찾아본다. 큰 방향 / 고객이 보는 결정 / 되돌릴 수 있는 코드 분기로 나눠 다르게 묻고, 코드 분기는 묻지 않고 HANDOFF 에 남긴다. 옛 결정과 어긋나면 "D0003 을 대체할까요?". 한 작업에 질문 다섯 개 안팎.
- **만들기** — 규칙 ID 마다 테스트 먼저(`writing-tests`). 코드 지침은 `writing-code`, 로딩·레이아웃 밀림은 `writing-ui`.
- **끝** — 프로젝트의 typecheck · lint · test 통과가 끝의 기준. 돌리지 않은 검사를 통과했다고 하지 않는다. 시연 전에는 Claude Code 기본 `/code-review`.
- **문서** — 코드를 고치면 같은 작업에서 스펙·문서도 고친다.

## 문서 셋

| 알고 싶은 것 | 정본 | 스킬 |
|---|---|---|
| **무엇을 위해** 하나 | `FRAME.md` — 고객 문제 한 줄(인용) · 대체할 업무 흐름 · 완료 기준 · 범위 경계 · 원칙(A 가 B 보다 우선) · 위험 질문 · 용어 · 가정 · 버전 | `/fde-frame` |
| 이 모듈은 **지금** 어떻게 동작하나 | `spec/module-N-<이름>.md` — 목적 · 규칙 표(M1-2) · Mermaid 흐름도 · 화면 · 시험 | `/fde-spec` |
| **왜** 그렇게 정했나 | `decisions/NNNN-<slug>.md` — ADR 형식, 한 파일에 결정 하나, 사용자 문장 그대로 | `/fde-decision` |
| **지금** 무엇이 진행 중인가 | `HANDOFF.md` — 60줄 안의 게시판. 진행 중 작업 · 다음 한 걸음 · 막힌 것 | `/fde-handoff` |

같은 사실을 두 곳에 쓰지 않고 경로·id 로 가리킨다. 그래야 한쪽만 고쳐 다른 쪽이 낡는 일이 없다.

## 흐름

```
과제 시작     /fde-brief → /fde-frame         (자료 요약 → 나침반 FRAME.md, 1일 과제면 60~90분)
모듈마다      ② 합의  /fde-spec ⇄ /fde-decision   (정하면 바로 기록, 기록하면 스펙을 맞춤)
              ③ 구현  규칙 ID 마다 테스트 먼저 (writing-tests · writing-code)
              ④ 검증  typecheck·lint·test 통과 → spec.mjs done (규칙마다 테스트가 있어야 완료 표시)
                      (권장) /fde-relay — 만든 쪽이 아닌 모델의 교차 리뷰, 지적은 재현 테스트로 판정
수시로        /fde-handoff                    (작업이 끝나거나 세션을 나눌 때)
              /fde-frame 고치기                (가정이 바뀌었을 때 — 버전을 올리고 이유 한 줄)
보고할 때     /fde-report                     (1쪽 메모 → 맥락 없는 독자의 되말하기 → 한 가지씩 고침)
발표할 때     /fde-pitch                      (메모가 있으면 그 결론·근거가 장 제목의 재료)
언제든        /fde                            (지휘자 — 지금 어디, 다음 한 걸음, "진행"이면 그 스킬을 부름)
```

순서는 강제하지 않는다. `/fde` 가 파일 상태에서 위치를 계산해 다음 한 걸음을 먼저 말하고(레일), 막지는 않는다. 장부는 없다.

| 스킬 | 산출물 |
|---|---|
| fde-frame | `FRAME.md` (Claude 는 후보·인용만, 고르고 쓰는 것은 사용자) |
| fde-brief | 대화에 쓰는 불렛 요약 (ELI5 + ASD-STE100, 불렛마다 출처 위치). 요청하면 `notes/요약-*.md` |
| fde-spec | `spec/module-N-<이름>.md` |
| fde-decision | `decisions/NNNN-<slug>.md` → `.fde/decisions.json`(생성물) |
| fde-handoff | `HANDOFF.md` · `HANDOFF-log.md` · 일회용 세션 넘김 문서(OS 임시 폴더) |
| fde-report | `report/<이름>/` — `card.md`(청중·의도·구조) · `v1.md, v2.md …`(옛 버전을 지우지 않음) · `review-N.md`(되말하기 · 차이 하나 · 고칠 것 하나) |
| fde-pitch | `pitch/index.html` — 어떤 과제든 같은 모양의 5초 슬라이드 |
| fde-relay | 다른 모델(Codex)과 Paseo 로 주고받기 — 교차 리뷰 `.fde/relay/review-*.json`(`seokit-review/1`) · 핸드오프 넘김 문서·작업 끝 브리핑 · 위원회. 모양은 `references/agent-output.md` 하나 |
| fde | 지휘자 — 파일을 쓰지 않는다("진행" 뒤의 `spec.mjs done` 완료 표시만 예외) |
| writing-tests | 테스트 쓰는 법(순서 · 잡는 고장 · 진짜 코드) — 테스트를 쓸 때 참고 |
| writing-code | 코드 쓰는 법(범위 · 구조 · 근본 원인 · TypeScript · React) — 코드를 쓸 때 참고 |
| writing-ui | 로딩·비동기 상태와 레이아웃 밀림 — 텍스트만 로딩 금지, 스켈레톤은 최종 콘텐츠와 같은 크기. 화면을 고치기 전에 과제 규약을 읽고, 없으면 사내 시스템 기본값을 쓴다. 시연 전 반드시 목록(잘린 값, 아이콘 버튼 이름, 키보드, 색만으로 전하는 상태, 의미색, 넘치는 표, 오류 문구). 고칠 때는 지우기 → 있는 것(과제 래퍼·토큰, 없으면 플랫폼 기본 요소) → 값 → 더하기 순서. Vercel Web Interface Guidelines · jakubkrehel/skills 에서 고른 규칙 포함 |

## 설계 원칙

- **나침반부터, 그러나 막지 않는다.** 지난 과제에서는 고객 문제 한 줄 없이 만들다 보니 코드 갈림길 질문을 판단할 기준이 없었다. FRAME 이 그 기준이고, 에이전트는 묻기 전에 원칙·범위 경계로 먼저 판단한다. 흐름은 훅으로 막지 않고 `/fde` 의 안내로 이끈다(앞쪽에서 막는 단계 게이트는 2026-12 에 실제 진행과 어긋나 뺐다).
- **사용자의 결정은 사용자의 말로.** 결정 기록의 `>` 인용은 사용자가 한 말 그대로다. Claude 는 맥락을 정리할 수 있지만 이유를 대신 쓰지 않는다. 슬라이드의 결정 장은 이 문장을 렌더러가 직접 넣으므로 다듬을 길이 없다.
- **기록할 결정만 기록.** 되돌리기 어렵고 · 맥락 없이 보면 이상하고 · 진짜 대안이 있었던 것만. 나머지는 스펙의 규칙 한 줄이다.
- **결정은 지우지 않고 대체한다.** 과제 폴더는 git 이 아닐 수 있고, 발표에서 "왜 바꿨나"를 설명해야 한다.
- **그림은 규칙과 함께 낡지 않게.** 스펙의 규칙 ID 는 흐름도 분기 이름과 테스트 이름에 같이 들어간다. `spec.mjs check` 가 규칙 ↔ 그림의 어긋남을 잡는다.
- **요약은 자료가 말한 것만.** `fde-brief` 는 한 불렛에 사실 하나, 출처 위치를 달고, 자료에 없는 것은 "자료에 없는 것"으로 따로 적는다. 추천을 섞지 않는다.
- **모양은 스크립트, 내용은 모델.** 모델은 md·JSON 을 쓰고 검사·렌더는 스크립트가 한다. 발표 슬라이드의 디자인·순서·글자 크기·장당 분량은 렌더러가 정하므로 어떤 과제든 같은 틀로 나온다.
- **숨길 수 없는 칸은 렌더러가 넣는다.** 임시 결정은 발표의 위험 장에 자동으로 실린다.
- **읽히는지는 맥락 없는 독자가 판단한다.** 작성자는 자기 맥락으로 빈칸을 채워 읽는다. `fde-report` 는 청중 설명과 본문만 담은 꾸러미를 새 서브에이전트에게 건네 되말하게 하고, 의도와 다른 곳 하나만 고친다. 스크립트는 형식(주장 제목 · 출처 숫자 · 요청 세 칸 · 구조 순서)만 잡는다.
- **확인한 것만 확인.** 열어 보지 못한 자료는 읽은 척하지 않는다. 슬라이드의 숫자는 출처 문장이나 CSV 계산에서만 온다. 아니면 `추정` 으로 표시된다.

## 스크립트

| 파일 | 역할 |
|---|---|
| `decisions.mjs` | 결정 기록 `new` · `check` · `build`(→ `.fde/decisions.json`) · `loadDecisions` |
| `frame.mjs` | 나침반 `new` · `check`(빈칸 · 근거 인용 · 원칙이 "A 가 B 보다" 꼴인가 · 버전 기록) · `bump`(버전 +1, 이유 한 줄) |
| `status.mjs` | 지휘자가 읽는 상태: FRAME · 모듈별 단계(합의·구현·검증·완료) · HANDOFF · 임시 결정 · 다음 한 걸음 |
| `spec.mjs` | 모듈 스펙 `new` · `check`(규칙 ↔ 흐름도 · 결정 참조) · `tests`(모듈 완료 전: check + 규칙마다 테스트가 있나) · `done`(tests 통과 시 완료 표시) |
| `handoff.mjs` | 게시판 `init` · `check`(길이 · 인용 · 경로 · 결정 참조) · `session`(일회용 넘김 경로) |
| `pitch.mjs` | 슬라이드 `init`(빈 틀) · 검증 → `pitch/index.html` · `check` |
| `pitch-data.mjs` | 슬라이드 수치: CSV 의 파일·열·집계 → 값 |
| `report.mjs` | 보고 메모 `new` · `check`(형식) · `reader`(독자 꾸러미, `--pitch` 는 슬라이드 제목) · `review` · `next` |
| `relay.mjs` | 다른 모델과 주고받기 `packet review`(FRAME·스펙·diff 만 담은 리뷰 꾸러미) · `check review\|handoff\|brief`(형식 계약 검사) · `agents`(AGENTS.md 에 rules.md + 형식 계약 블록, `--check`) · `schema` |
| `pitch-fit.mjs` | headless Chrome 으로 장마다 넘침·작은 글자·겹침 측정 |

다른 모델과 주고받기: `references/agent-output.md`(형식 계약 — 리뷰 결과 JSON · 넘김 문서 · 작업 끝 브리핑) · `references/review.schema.json`(`paseo run --output-schema` 용). Claude 는 훅으로, Codex 는 `AGENTS.md` 의 seokit 블록으로 같은 규칙과 같은 형식을 읽는다.

규격: `references/layout.md`(문서 셋·과제 폴더), `references/pitch-schema.md`, `references/report-standard.md`(보고 기준 — fde-report·fde-pitch 공통).

사내 시스템 UI: `references/internal-ui-defaults.md`(무채색 + 예외색 둘, 상태 톤 6가지, 모서리 2/4/6, 외부 리뷰 스킬에 알릴 관례) · `templates/internal-ui/tokens.css`(Tailwind 기본 팔레트·모서리·그림자를 지운 토큰 템플릿, 과제의 `src/ds/` 로 복사). `references/internal-ui-checks.md`(토큰이 못 잡는 고장 16가지를 찾는 grep 명령과 고치는 법). `scripts/ui-tokens.test.mjs` 가 템플릿의 대비와 팔레트 제거를 잰다.

## 테스트

```bash
node --test 'plugins/seokit/scripts/*.test.mjs' 'plugins/seokit/hooks/*.test.mjs' 'plugins/seokit/disabled/scripts/*.test.mjs'
```

## 바뀐 것 (2026-12)

- `fde-relay` 와 형식 계약(`references/agent-output.md`)을 더했다. Claude 와 Codex 를 Paseo 로 함께 쓸 때, 두 모델의 관점은 달라도 산출물의 모양은 같게 하려는 것이다. Paseo 의 `/paseo-handoff`·`/paseo-advisor` 는 결과 양식이 없거나 seokit 넘김 문서와 다른 양식을 쓴다. 그리고 Codex 는 SessionStart 훅으로 들어가는 `rules.md` 를 받지 못한다. 그래서 형식은 계약 한 장과 검사 스크립트가, Codex 쪽 규칙은 `relay.mjs agents` 가 만드는 AGENTS.md 블록이 맡는다. 리뷰 꾸러미에는 만든 쪽의 결론을 넣지 않는다(fde-report 의 맥락 없는 독자와 같은 이유).

- **플러그인을 하나로 합쳤다** (`seokit-dev` + `seokit-consulting` → `seokit`). 실제 일은 컨설팅과 개발이 섞여 있어 나눌 이유가 없었다. 개발 쪽은 최소로 줄였다.
  - 뺀 것: `tdd`·`review-loop`(기계 검사는 그냥 돌리고 그 통과가 게이트), `code-reviewer` agent(Claude Code 기본 `/code-review` 를 쓴다), 문서 동기화 훅(`rules.md` 한 문장으로 충분했다), `update-docs`·`init`·`explain-diff-notion`·`code-rules`·`typescript-best-practice`(필요한 것만 `writing-code` 로 줄여 옮김).
  - 남긴 것: `writing-tests`(옛 `tdd` 의 좋은 테스트 지침), `rules.md`(모든 레포에 주입, 결정 질문 세 층 포함), `disabled/api-scaffold`(꺼 둔 채).
  - 설치 이름이 `seokit@seokit` 으로 바뀐다. 옛 두 플러그인은 지우고 다시 설치한다.

- `fde-frame` 과 `FRAME.md`(나침반)를 더하고, `fde` 를 읽기 전용 안내에서 지휘자로 바꿨다. 지휘자는 장부 없이 파일 상태(`status.mjs`)에서 과제 시작·모듈 루프의 위치를 계산해 다음 한 걸음을 말한다. 훅으로 막지 않는다. 근거: `docs/research/reports/` 의 두 보고서(먼저 한 쪽을 쓰고 빠르게 짓기 · 레일은 깔고 철문은 세 개만)와, 이 플러그인 첫 버전의 단계 게이트를 3일 만에 뺀 경험. 결정 질문을 세 층으로 나누는 개편은 한 과제를 써 본 뒤에 넣는다.

- 플러그인 이름을 `seokit-fde` 에서 `seokit-consulting` 으로 바꿨다(마켓플레이스도 `frontend-development-plugin` → `seokit`). 스킬 이름(`fde-*`)은 그대로다. 코드 스킬은 두지 않고 `seokit-dev` 의 `tdd`·`review-loop` 를 쓰며, 모듈 스펙이 그 명세다. 모듈 완료 전 `spec.mjs tests` 로 규칙마다 테스트가 있는지 본다.

- `fde-report` 를 더했다. AIDP 교육 「보고자료 작성」의 기준(목적·독자 · 논리 · 근거 과장 · 독자 이해 · 대안·조건 · 다음 행동, 컨텍스트 싱크에 따른 두괄식·미괄식·혼합형)을 `references/report-standard.md` 한 곳에 두고, 설명자 없이 읽는 1쪽 메모와 되말하기 루프를 맡는다. fde-pitch 에 합치지 않은 이유: pitch 는 설명자가 있는 5초 슬라이드라 읽는 자료와 원칙이 반대이고, 순서가 고정이라 구조를 고를 수 없다. pitch 는 같은 기준 파일을 읽고, 제목 확인을 맥락 없는 독자에게 맡긴다.

- `fde-checkin` · `fde-checkout` · `fde-defend` · `fde-decide` 와 장부의 단계 게이트를 뺐다. 실습 00023 에서 결정이 HANDOFF 한 파일(300KB)에 쌓이고, 단계 게이트가 실제 진행(모듈마다 설계·구현이 겹침)과 어긋났기 때문이다. 결정은 `fde-decision`, 진행 상태는 `fde-handoff`, 모듈 정의는 `fde-spec` 이 맡는다.
- `fde-scaffold` · `fde-trace` 와 장부(`fde-ledger.mjs`)를 뺐다. 실제 과제(00023)에서 trace 는 한 번도 쓰이지 않았고, scaffold 는 뼈대를 한 번 만든 뒤 앱을 손으로 다시 짰다.
- `fde-brief` 는 HTML·`brief.json`·장부 대신 대화에 쓰는 불렛 요약이 됐다. 실습 문서뿐 아니라 사용자가 가리킨 어떤 자료든 받는다.
- `fde-pitch` 는 1쪽 품의서를 빼고, 어떤 과제든 같은 모양의 슬라이드를 내는 프레임이 됐다(`fde-pitch/3`). 5초 기준(결론 제목 + 시각 요소 하나 + 본문 40자, 24px 이상)과 넘침 검사를 렌더러가 강제하고, 추적표·체크아웃 없이 `sources` 와 결정 기록만으로 출처를 검사한다.

옛 과제의 `.fde/decisions.json` 은 그대로 읽힌다. 옛 `.fde/ledger.json`·`brief.json` 은 남아 있어도 아무 스킬도 읽지 않는다.
