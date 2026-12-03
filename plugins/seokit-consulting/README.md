# seokit-consulting

FDE 실습 과제를 진행하면서 **"지금 어떻게 동작하나 · 왜 그렇게 정했나 · 지금 무엇이 진행 중인가"** 를 각각 한 곳에만 적게 만드는 플러그인.

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit-consulting@seokit
/plugin install seokit-dev@seokit        # 구현(tdd·review-loop)에 쓴다
```

스크립트는 Node 18+ 만 쓴다(의존성 없음). 슬라이드 넘침 검사(`pitch-fit.mjs`)는 Chrome·Edge·Chromium 중 하나가 필요하다(`CHROME_PATH` 로 지정 가능).

## 문서 셋

| 알고 싶은 것 | 정본 | 스킬 |
|---|---|---|
| 이 모듈은 **지금** 어떻게 동작하나 | `spec/module-N-<이름>.md` — 목적 · 규칙 표(M1-2) · Mermaid 흐름도 · 화면 · 시험 | `/fde-spec` |
| **왜** 그렇게 정했나 | `decisions/NNNN-<slug>.md` — ADR 형식, 한 파일에 결정 하나, 사용자 문장 그대로 | `/fde-decision` |
| **지금** 무엇이 진행 중인가 | `HANDOFF.md` — 60줄 안의 게시판. 진행 중 작업 · 다음 한 걸음 · 막힌 것 | `/fde-handoff` |

같은 사실을 두 곳에 쓰지 않고 경로·id 로 가리킨다. 그래야 한쪽만 고쳐 다른 쪽이 낡는 일이 없다.

## 흐름

```
자료를 받음   /fde-brief  ("요약 정리해줘")
모듈마다      /fde-spec ⇄ /fde-decision      (정하면 바로 기록, 기록하면 스펙을 맞춤)
구현          seokit-dev 의 tdd · review-loop (모듈 스펙이 명세, 규칙 ID 가 게이트)
모듈 완료     spec.mjs tests  (규칙마다 테스트가 있나)
수시로        /fde-handoff                    (작업이 끝나거나 세션을 나눌 때)
보고할 때     /fde-report                     (1쪽 메모 → 맥락 없는 독자의 되말하기 → 한 가지씩 고침)
발표할 때     /fde-pitch                      (메모가 있으면 그 결론·근거가 장 제목의 재료)
언제든        /fde                            (지금 어디, 다음 무엇)
```

순서는 강제하지 않는다. 각 스킬은 필요한 입력 파일이 없을 때만 멈추고 먼저 할 일을 안내한다.

| 스킬 | 산출물 |
|---|---|
| fde-brief | 대화에 쓰는 불렛 요약 (ELI5 + ASD-STE100, 불렛마다 출처 위치). 요청하면 `notes/요약-*.md` |
| fde-spec | `spec/module-N-<이름>.md` |
| fde-decision | `decisions/NNNN-<slug>.md` → `.fde/decisions.json`(생성물) |
| fde-handoff | `HANDOFF.md` · `HANDOFF-log.md` · 일회용 세션 넘김 문서(OS 임시 폴더) |
| fde-report | `report/<이름>/` — `card.md`(청중·의도·구조) · `v1.md, v2.md …`(옛 버전을 지우지 않음) · `review-N.md`(되말하기 · 차이 하나 · 고칠 것 하나) |
| fde-pitch | `pitch/index.html` — 어떤 과제든 같은 모양의 5초 슬라이드 |
| fde | 읽기 전용 안내 |

## 설계 원칙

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
| `spec.mjs` | 모듈 스펙 `new` · `check`(규칙 ↔ 흐름도 · 결정 참조) · `tests`(모듈 완료 전: check + 규칙마다 테스트가 있나) |
| `handoff.mjs` | 게시판 `init` · `check`(길이 · 인용 · 경로 · 결정 참조) · `session`(일회용 넘김 경로) |
| `pitch.mjs` | 슬라이드 `init`(빈 틀) · 검증 → `pitch/index.html` · `check` |
| `pitch-data.mjs` | 슬라이드 수치: CSV 의 파일·열·집계 → 값 |
| `report.mjs` | 보고 메모 `new` · `check`(형식) · `reader`(독자 꾸러미, `--pitch` 는 슬라이드 제목) · `review` · `next` |
| `pitch-fit.mjs` | headless Chrome 으로 장마다 넘침·작은 글자·겹침 측정 |

규격: `references/layout.md`(문서 셋·과제 폴더), `references/pitch-schema.md`, `references/report-standard.md`(보고 기준 — fde-report·fde-pitch 공통).

## 테스트

```bash
node --test 'plugins/seokit-consulting/scripts/*.test.mjs'
```

## 바뀐 것 (2026-12)

- 플러그인 이름을 `seokit-fde` 에서 `seokit-consulting` 으로 바꿨다(마켓플레이스도 `frontend-development-plugin` → `seokit`). 스킬 이름(`fde-*`)은 그대로다. 코드 스킬은 두지 않고 `seokit-dev` 의 `tdd`·`review-loop` 를 쓰며, 모듈 스펙이 그 명세다. 모듈 완료 전 `spec.mjs tests` 로 규칙마다 테스트가 있는지 본다.

- `fde-report` 를 더했다. AIDP 교육 「보고자료 작성」의 기준(목적·독자 · 논리 · 근거 과장 · 독자 이해 · 대안·조건 · 다음 행동, 컨텍스트 싱크에 따른 두괄식·미괄식·혼합형)을 `references/report-standard.md` 한 곳에 두고, 설명자 없이 읽는 1쪽 메모와 되말하기 루프를 맡는다. fde-pitch 에 합치지 않은 이유: pitch 는 설명자가 있는 5초 슬라이드라 읽는 자료와 원칙이 반대이고, 순서가 고정이라 구조를 고를 수 없다. pitch 는 같은 기준 파일을 읽고, 제목 확인을 맥락 없는 독자에게 맡긴다.

- `fde-checkin` · `fde-checkout` · `fde-defend` · `fde-decide` 와 장부의 단계 게이트를 뺐다. 실습 00023 에서 결정이 HANDOFF 한 파일(300KB)에 쌓이고, 단계 게이트가 실제 진행(모듈마다 설계·구현이 겹침)과 어긋났기 때문이다. 결정은 `fde-decision`, 진행 상태는 `fde-handoff`, 모듈 정의는 `fde-spec` 이 맡는다.
- `fde-scaffold` · `fde-trace` 와 장부(`fde-ledger.mjs`)를 뺐다. 실제 과제(00023)에서 trace 는 한 번도 쓰이지 않았고, scaffold 는 뼈대를 한 번 만든 뒤 앱을 손으로 다시 짰다.
- `fde-brief` 는 HTML·`brief.json`·장부 대신 대화에 쓰는 불렛 요약이 됐다. 실습 문서뿐 아니라 사용자가 가리킨 어떤 자료든 받는다.
- `fde-pitch` 는 1쪽 품의서를 빼고, 어떤 과제든 같은 모양의 슬라이드를 내는 프레임이 됐다(`fde-pitch/3`). 5초 기준(결론 제목 + 시각 요소 하나 + 본문 40자, 24px 이상)과 넘침 검사를 렌더러가 강제하고, 추적표·체크아웃 없이 `sources` 와 결정 기록만으로 출처를 검사한다.

옛 과제의 `.fde/decisions.json` 은 그대로 읽힌다. 옛 `.fde/ledger.json`·`brief.json` 은 남아 있어도 아무 스킬도 읽지 않는다.
