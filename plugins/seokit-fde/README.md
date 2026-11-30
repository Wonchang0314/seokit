# seokit-fde

FDE 실습 과제를 **매일 같은 흐름**으로 진행하고, 산출물마다 "왜 이렇게 만들었나"를 설명할 수밖에 없게 만드는 플러그인.

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit-fde@frontend-development-plugin
```

스크립트는 Node 18+ 만 쓴다(의존성 없음). `fde-scaffold` 가 만드는 과제 프로젝트는 pnpm 이 필요하고(Node ^22.18 · ^24.11 · 26 이상) `pnpm install` 로 React·Base UI·Vite+·`@faker-js/faker`·`wrangler` 를 받는다.

## 하루 흐름

```
아침   /fde-brief ──▶ /fde-checkin
낮     (선택: /fde-decide) ──▶ /fde-scaffold ──▶ tdd · review-loop ──▶ /fde-trace
저녁   /fde-checkout ──▶ /fde-defend        (18:00 피드백 전)
제출일 /fde-pitch
언제든 /fde   (장부를 읽고 현재 위치·다음 단계 안내)
```

| 스킬 | 상태 | 먼저 쓰는 쪽 | 산출물 |
|---|---|---|---|
| fde-brief | ✅ | Claude (서브에이전트) | `.fde/brief.html` |
| fde-checkin | ✅ | 학습자 메모 → Claude 가 빈칸만 질문 | `.fde/checkin-YYYYMMDD.html` |
| fde-decide | ✅ | Claude 가 모듈을 쉽게 설명(규칙은 빼고) → 학습자가 자기 말로 이해·결정 → Claude 가 선임 FDE 로 반박. 선택 단계, 직접 부를 때만 (defend 만 이것이 필요) | `.fde/decisions.md` |
| fde-scaffold | ✅ | Claude 뼈대 / 경계값 기대값은 학습자 확인 | `app/` `seed/` `tests/` `verify.mjs` (React SPA + Base UI, pnpm + Vite+, 브라우저 저장, Workers 정적 배포, RED 목록) |
| fde-trace | ✅ | Claude (테스트는 실제 실행) | `analysis.md` (요구→모듈→코드→테스트→화면) |
| fde-checkout | ✅ | Claude 증거 수집 / 판정·수용·재합의·학습은 학습자 | `.fde/checkout-YYYYMMDD.html` |
| fde-defend | ✅ | 학습자 답변 / Claude 가 고객 실무 책임자·선임 FDE 역할로 질문·판정 | `.fde/defend-YYYYMMDD.md` |
| fde-pitch | ✅ | Claude (재료는 decisions 의 학습자 문장, 위험은 렌더러가 자동 노출) | `pitch/index.html` 슬라이드 + `pitch/memo.html` 1쪽 품의서 |
| fde | ✅ | — (읽기 전용) | 현재 위치·다음 단계 안내 |

## 설계 원칙

- **모양은 스크립트, 내용은 모델.** 모델은 JSON 만 쓰고 `scripts/render.mjs` 가 HTML 을 만든다 → 과제가 바뀌어도 산출물 모양이 같다. 필수 칸·자료번호 참조·체크인 50자 제한·활동형 완료 조건 거절은 렌더러가 기계적으로 검사한다.
- **게이트는 exit code.** 단계 선행 조건은 `scripts/fde-ledger.mjs` 의 `GATES` 가 단일 출처. 스킬은 막히면 우회하지 않고 멈춘다. 그리고 모든 단계는 `done` 기록 전에 장부가 산출물을 직접 재검사(`HARD_CHECKS`)한다 — 빈칸이 있거나, 임시 결정을 `done` 으로 숨기거나, 체크아웃에서 아침 약속을 고치거나 침묵을 수용으로 적거나, PT 에서 학습자 문장을 다듬어 인용하면 기록 자체를 거부한다.
- **숨길 수 없는 칸은 렌더러가 넣는다.** 임시 결정은 앱 상단 띠·체크아웃·analysis·PT 위험 슬라이드·품의서에 자동으로 실리고, 실패한 테스트와 수용 상태도 PT 에 자동으로 실린다.
- **원래 약속은 지우지 않는다.** 오늘 체크인은 덮어쓰지 않고, 변경은 체크아웃의 재합의로 남긴다.
- **시드 = 고정 경계값 + seed 고정 faker.** `fde-scaffold` 의 `seed/` 는 두 층이다. ① 판정이 갈리는 경계·예외 행(예: `-101`·`101`·`102`, 마스터 미연결 영업그룹, 직영점)은 손으로 쓴 fixture. 행마다 어떤 규칙을 증명하는지 주석을 단다. ② 나머지 대량 행(거래처명·지점·날짜·일반 금액)은 `@faker-js/faker` 의 `ko` 로케일로 만들고 `faker.seed(<실습번호>)` 로 고정한다. 랜덤 생성만으로는 경계값이 나온다는 보장이 없고, seed 를 고정하지 않으면 실행할 때마다 숫자가 달라져 v1/v2 비교와 "전일 대비 변동"을 설명할 수 없다.
- **확인한 것만 확인.** 열어 보지 못한 원천 자료는 `미확인` 으로 표시하고 자료 요청 목록으로 만든다.

## 스크립트

| 파일 | 역할 |
|---|---|
| `fde-ledger.mjs` | 장부 · 단계 게이트 · 기록 전 재검사 · `next` |
| `render.mjs` | brief · checkin · checkout 검증 → HTML |
| `decisions.mjs` | 설계 결정 검증 → `decisions.md` |
| `scaffold.mjs` | `gen` 뼈대 생성(덮어쓰지 않음) · `check` 뼈대 검사 |
| `trace.mjs` | 추적표 검증 + 테스트 실제 실행(TAP) → `analysis.md` |
| `defend.mjs` | 방어 연습 기록 검증 → md |
| `pitch.mjs` | PT 검증 → `pitch/index.html` · `pitch/memo.html` |

규격: `references/ledger.md`, `references/brief-schema.md`, `references/source-notes-schema.md`, `references/schemas.md`.

## 테스트

```bash
node --test 'plugins/seokit-fde/scripts/*.test.mjs'
```
