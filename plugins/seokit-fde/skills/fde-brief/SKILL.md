---
name: fde-brief
description: FDE 실습 과제 문서(.md)를 받아 배경지식 0인 초보자도 한눈에 이해하는 요약 HTML을 만들고 과제 장부를 연다. 서브에이전트가 원문에서 모듈·완료 기준(DoD)·근거 자료·판단 갈림길·고객 질문을 뽑고, 로컬 읽기 전용 클론(~/aidp-refs)에 원천 자료(회의록·인터뷰·CSV)가 있으면 병렬 판독자가 원본과 대조해 일치·불일치·원본 전용 사실을 붙인다. 고정 규격 JSON → 렌더러 HTML. 트리거 — "/fde-brief <실습.md>", "이 실습 자료 요약해줘", "과제 받았어 정리해줘". 과제의 첫 단계이며, 다음은 모듈마다 fde-spec.
argument-hint: <실습 문서 경로.md> [projectDir]
---

# fde-brief — 실습 문서 → 초보자용 한눈 요약

목표: 실습 문서 하나만 받은 상태에서, **오늘 무엇을 왜 만들어야 하는지 10분 안에 이해되는 1장**을 만든다. 요약은 사실 정리다 — 설계 판단(정답)은 쓰지 않는다. 판단은 사용자가 내리고 `fde-decision` 으로 기록한다.

공유 규격: `${CLAUDE_PLUGIN_ROOT}/references/ledger.md`, `${CLAUDE_PLUGIN_ROOT}/references/brief-schema.md` (없으면 이 파일 기준 `../../references/`). 스크립트: `${CLAUDE_PLUGIN_ROOT}/scripts/` (`fde-ledger.mjs`, `render.mjs`).

## 절차

### 1. 과제 폴더 정하기 (메인, 도구 2~3회)

- 입력 md 에서 실습 관리번호와 제출 폴더 이름만 grep 으로 뽑는다. 본문 전체를 메인 컨텍스트로 읽지 않는다 — 그건 서브에이전트 몫이다.
  ```bash
  grep -m1 -oE '실습 관리번호 \*\*[0-9]{5}\*\*' "$MD"; grep -m1 -oE '[0-9]{5}-[a-z0-9-]+/' "$MD"
  ```
- projectDir 이 인자로 오면 그대로 쓴다. 아니면 `submissions/<학습자 관리번호>/<실습번호>-<slug>/`. 학습자 관리번호는 레포 루트 `.fde-profile.json` 의 `learnerId` 에서 읽고, 없으면 사용자에게 한 번 묻고 그 파일에 저장한다.
- 장부 열기: `node "$S/fde-ledger.mjs" init <dir> --id <번호> --title "<제목>" --source "$MD"` — 이미 있으면 덮어쓰지 않는다. 이미 `brief=done` 이면 다시 만들지 물어본다.

### 2. 원천 자료 찾기 (메인, 싸게)

원문에 나온 원천 자료 경로(리포·파일·CSV)를 grep 으로 뽑고, **로컬 읽기 전용 클론**에서 찾는다.

- 기본 위치: `~/aidp-refs/client-project-references/<domain>/<repo>/` (통합 참조 리포). 도메인 폴더 이름은 `ls ~/aidp-refs/client-project-references` 로 확인하고, 원문 리포 이름(예: `convenience-ontology`)으로 맞춘다. `~/aidp-refs/` 바로 아래의 개별 클론(cms-lab 등)도 본다.
- 클론이 없으면 GitHub 리포만 `gh repo view` 로 권한을 점검한다. 성공하면 `접근 가능`, 나머지는 전부 `미확인` 으로 두고 3단계 B 를 건너뛴다.
- 원문 경로마다 `있음/없음` 표를 만들고 파일 크기(`wc -c`)를 잰다. 클론에는 원문에 없는 파일이 더 있을 수 있다. 같은 폴더의 파일이면 판독 대상에 넣는다.
- 바이너리(`.xlsx`, `.pdf`, `.gz`)는 이 단계에서 판독하지 않는다. `접근 가능` 으로 두고 자료 요청 목록에 "구조 프로파일링 필요(openpyxl)" 로 남긴다.

### 3. 서브에이전트 (병렬)

한 메시지에서 동시에 띄운다. 모두 `subagent_type: general-purpose`, `model: sonnet`.

**A. 요약 작성자** (항상)

> 너는 FDE 실습 문서를 신입용 요약 JSON 으로 옮기는 작성자다.
> 1. `<dir>/.fde/source.md` 전체와 `<brief-schema.md>` 를 읽는다.
> 2. 규격대로 `<dir>/.fde/brief.json` 을 쓴다. sources 의 status 는 이 표를 그대로 쓴다: <2단계 표>. 판독 대상 파일은 일단 `접근 가능` 으로 둔다(판독 노트가 오면 `확인` 으로 바꾼다).
> 3. `node <render.mjs> brief <brief.json> <brief.html>` 로 검증 실패가 0건이 될 때까지 고친다.
> 4. 보고는 5줄 이내: 배열 길이, `(추정)` 위치.
> 금지: 원문에 없는 사실 추가, 원문 표 행 합치기, decision.note 에 추천안, 스포일러를 later 밖에 쓰기.

**B. 원본 판독자** (판독 대상이 있을 때. 텍스트 합계 150KB 를 넘으면 파일 크기 기준으로 2명에게 나눈다. 큰 문서 1~2개 / 나머지)

> 너는 고객 원천 자료를 읽고 실습 문서의 주장과 대조하는 판독자다. 쓰기는 `<dir>/.fde/source-notes-<n>.json` 하나만 한다.
> 1. `<source-notes-schema.md>` 를 읽는다. 실습 문서 `<dir>/.fde/source.md` 에서는 '처음 받은 인터뷰와 데이터 요약' 표(자료 관리번호)와 모듈 표만 읽는다.
> 2. 담당 파일 <목록> 을 끝까지 읽는다. CSV·TSV 는 헤더와 행 수, 앞 20행, 키 컬럼의 고유값을 본다.
> 3. 각 파일의 facts·supports·conflicts 를 `loc` 와 함께 쓴다. 자료 관리번호마다 원본에서 뒷받침되는 위치를 찾는 게 핵심이다.
> 4. 보고는 5줄 이내: 파일별 판독 범위(full/head), 자료번호별 일치/다름/못 찾음, 가장 중요한 원본 전용 사실 2개.
> 금지: 개인정보·실거래 행 원문 옮기기, 거래처·지점·상호명(브랜드 포함)을 그대로 쓰기 — 역할·유형으로 대체(예: "편의점 가맹 법인 A"), 읽지 않은 파일에 대해 쓰기, 원천 리포 수정.

### 4. 합치기와 검수 (메인)

1. **합치기.** A 와 B 가 모두 끝나면, A 에게 `SendMessage` 로 `source-notes-*.json` 경로를 넘긴다. 그리고 다음을 시킨다: 읽은 파일을 sources 에서 `확인` 으로 바꾸기, evidence 마다 `verdict`·`refs` 채우기, `conflicts`·`findings` 작성, 재렌더. findings 는 구현·판단을 바꾸는 것만 5~10개로 추리게 한다.
2. **행 수 대조.** 원문 표 행 수를 grep 으로 세어(`grep -cE '^\| 0000[0-9]' source.md` 등) evidence·modules·dod·openQuestions 길이와 맞춘다.
3. **원본 대조 표본 확인.** `원본과 다름` 판정 하나와 `원본 일치` 판정 하나를 골라, 메인이 refs 의 위치를 직접 열어(`sed -n`) 판정이 맞는지 본다. 틀리면 A 에 고치게 한다.
4. **초보자 문장.** brief.json 의 `story`·`glossary` 에서 용어를 모르면 막히는 문장이 있는지 본다.

### 5. 마무리

```bash
node "$S/fde-ledger.mjs" set <dir> brief done --file .fde/brief.json --file .fde/brief.html
```
HTML 을 내장 브라우저에서 `file://<절대경로>` 로 띄운다(안 되면 `open`). 사용자에게는 다음만 짧게 알린다:

- 요약 파일 경로 (링크)
- 원본 대조 결과: `확인` 자료 수, `원본과 다름` 건수와 가장 중요한 1건, 원본에만 있던 사실 중 가장 중요한 1건
- `미확인`·`접근 가능`(바이너리) 자료 중 가장 먼저 열어야 할 것 1개
- 다음 단계: "모듈을 하나 골라 `/fde-spec <번호>` 로 동작을 정리하고, 정해지는 것은 `/fde-decision` 으로 남깁니다. `/fde-handoff` 로 게시판(HANDOFF.md)도 엽니다."
