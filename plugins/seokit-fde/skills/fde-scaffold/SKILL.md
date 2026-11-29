---
name: fde-scaffold
description: FDE 실습에서 설계 결정(decisions.json)이 기록된 뒤, 고정 스택(정적 SPA + 브라우저 저장 + Cloudflare Workers 정적 배포) 뼈대를 만든다. judgment 결정마다 순수 규칙 함수 하나·경계값 fixture 2개 이상·RED 테스트 하나를 잇고, 대량 시드는 @faker-js/faker 를 실습번호로 seed 고정해 만든다. 규칙 구현(GREEN)은 하지 않는다 — tdd 로 넘긴다. 트리거 — "/fde-scaffold", "뼈대 만들어줘", "프로토타입 시작". fde-decide 가 done 또는 provisional 이어야 실행된다.
argument-hint: (선택) projectDir
---

# fde-scaffold — 결정을 실행 가능한 RED 목록으로

이 단계의 산출물은 **결정이 코드·데이터·테스트로 이어진 뼈대**다. 화면 구현이나 규칙 구현은 이 단계에서 하지 않는다. 규칙은 `tdd` 로 결정 하나씩 RED → GREEN 으로 만들고, 다 만들면 `review-loop` 를 돈다.

규격: `${CLAUDE_PLUGIN_ROOT}/references/ledger.md`, `${CLAUDE_PLUGIN_ROOT}/references/schemas.md`(fixtures). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/scaffold.mjs`. 없으면 이 파일 기준 `../../`.

## 고정 스택 (바꾸지 않는다)

| 층 | 선택 | 이유 (고객·인계 관점) |
|---|---|---|
| 화면 | 정적 HTML + ES 모듈, 프레임워크·빌드 없음 | 고객 담당자가 파일을 열어 읽을 수 있고, 인계가 쉽다 |
| 저장 | 브라우저 localStorage (try/catch, 실패 시 "저장 안 됨" 표시) | 서버·DB·계정이 없어 보안 검토 없이 시연할 수 있다 |
| 배포 | Workers 정적 자산 (`wrangler.jsonc` 의 `assets`) | URL 하나로 고객이 직접 연다 |
| 시드 | 경계값 fixture(손으로 씀) + faker(`ko`, seed=실습번호, 기준일 고정) | 판정이 갈리는 행은 우연에 맡기지 않고, 나머지는 매번 같은 숫자 |
| 규칙 | `app/src/rules/index.js` 순수 함수, 결정 ID 이름 | 화면과 분리돼 테스트·추적이 된다 |

## 절차

### 1. 게이트

```bash
node "$S/fde-ledger.mjs" require <dir> scaffold
```
막히면 이유를 보여 주고 "`/fde-decide` 먼저" 라고 안내한 뒤 멈춘다. decide 가 `provisional` 이면 임시 결정 목록을 한 줄씩 보여 준다. 이 결정들은 앱 상단 노란 띠로 계속 노출된다.

### 2. 뼈대 생성

```bash
node "$S/scaffold.mjs" gen <dir>
```
이미 있는 파일은 덮어쓰지 않는다. 단, `app/src/decisions.js` 는 decisions.json 에서 다시 생성된다. 결정을 다시 열어 judgment 결정이 늘었다면 `tests/invariants.test.mjs` 와 `rules/index.js` 에 그 결정의 블록을 같은 모양으로 손으로 추가한다.

### 3. 경계값 fixture 쓰기 (Claude 초안 → 학습자 확인)

`seed/fixtures.json` 의 `rows` 를 채운다. 행마다 다음을 단다.
- `proves`: 이 행이 증명하는 결정 ID
- `why`: 왜 이 값인가
- `row`: 규칙 함수 입력
- `expect`: 결정 ID별 기대 판정

`_example` 은 지운다.

- 값의 출처: 결정의 `verify` 문장, brief DoD 의 경계값, brief `conflicts`(원본과 다른 수치)
- judgment 결정마다 **판정이 갈리는 양쪽**을 최소 2행 넣는다. 예: `101` 은 제외, `102` 는 포함.
- **기대값은 학습자의 판단이다.** 표(값 · 기대 판정 · why)를 보여 주고 `AskUserQuestion` 한 번으로 "이 기대값이 당신의 결정과 같은가"를 묻는다. 다르면 학습자 답으로 고친다. 결정 자체가 흔들리면 `/fde-decide <ID>` 로 돌려보낸다.
- 실제 고객 성명·연락처·주소·계좌·거래 행 원문, 실제 거래처·지점·상호명을 넣지 않는다. 관리번호는 5자리 합성값(예: `90001`)으로 쓴다.

### 4. 대량 시드 정의

`seed/generate.mjs` 의 `TABLES` 를 brief 의 엔티티(모듈·DoD 가 말하는 원장·마스터)에 맞춰 채운다.
- 컬럼 이름은 원천 자료(`확인` 된 CSV 헤더)나 DoD 를 따른다. 값은 전부 faker 로 만든다.
- 이름류는 `faker.company.name()`·`faker.person.fullName()` 같은 가상값만 쓴다. 날짜는 `faker.date.*` 를 쓴다. 기준일이 고정돼 있어 실행할 때마다 같은 날짜가 나온다.
- 경계값은 여기서 만들지 않는다.

```bash
cd <dir> && npm install && npm run seed && npm test
```
테스트가 **전부 실패하고 원인이 `미구현: D…` 인지** 확인한다. 이것이 RED 목록이다. 다른 이유로 실패하면(fixture 모양 오류 등) 고친다. 이 단계에서 규칙 함수를 구현하지 않는다.

### 5. 검사와 기록

```bash
node "$S/scaffold.mjs" check <dir>
node "$S/fde-ledger.mjs" set <dir> scaffold done --file app/ --file seed/
```
`check` 는 다음을 확인한다.
- 필수 파일이 있는가
- 결정마다 fixture 가 2개 이상이고 각각 `expect` 가 있는가
- 개인정보 형태(전화·이메일·주민번호·계좌)가 없는가
- seed 번호가 실습번호와 같은가
- 결정마다 RED 테스트와 규칙 함수가 있는가

장부도 같은 검사를 다시 하므로 우회할 수 없다.

### 6. 마무리

사용자에게 다음만 알린다.
- RED 목록(결정 ID · 불변식)
- 로컬 실행 방법: `npm run dev`. 정적 서버라면 무엇이든 된다(`fetch` 때문에 `file://` 로는 열 수 없다).
- 다음 할 일: `tdd` 로 결정 하나씩 GREEN, 화면은 `app/src/modules/m<N>.js` 의 `render` 에서 `ctx.rules` 를 써서 구현, 마치면 `/fde-trace`

배포(`npm run deploy`)는 외부 공개다. 사용자가 요청할 때만 실행하고, Cloudflare 로그인(`wrangler login`)은 사용자가 직접 한다.
