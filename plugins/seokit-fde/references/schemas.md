# 산출물 JSON 규격 — fixtures · trace · checkout · defend · pitch

검사 규칙의 단일 출처는 스크립트다. 이 문서의 예와 스크립트가 다르면 스크립트가 맞다. 값은 한국어, 키는 영어로 쓴다. brief 는 `brief-schema.md`, 결정은 `decisions.mjs` 를 본다.

## seed/fixtures.json — `fde-fixtures/1` (`scaffold.mjs check`)

```jsonc
{
  "schema": "fde-fixtures/1",
  "practiceId": "00017",
  "rows": [
    { "id": "F05", "table": "ledger", "proves": ["D1"], "why": "101: 초과가 아니므로 제외",
      "row": { "관리번호": "90005", "최종합계": 101 },        // 규칙 함수 입력 (합성값만)
      "expect": { "D1": 0 } }                                 // proves 의 결정마다 기대 판정
  ]
}
```
- judgment 결정(status done)마다 2행 이상. 전화·이메일·주민번호·계좌 형태가 있으면 실패한다.
- `expect` 값은 학습자가 확인한다. 테스트는 `rules.<결정ID 소문자>(row)` 와 `expect[ID]` 를 `deepEqual` 로 비교한다.

## .fde/trace.json — `fde-trace/1` (`trace.mjs`)

```jsonc
{
  "schema": "fde-trace/1",
  "practiceId": "00017",
  "rows": [
    { "id": "T1",
      "req": { "decision": "D1", "dod": 2 },          // dod(번호) · evidence(자료번호) · decision(ID) 중 1개 이상
      "module": 3,                                     // brief 모듈 번호
      "code": ["app/src/rules/index.js#d1"],           // 파일#심볼 — 디스크에서 검사
      "tests": ["tests/invariants.test.mjs::D1 최종합계가 101 이하이면 선수금은 0 이다"],
      "noTestWhy": "테스트가 없을 때만, 사실로",
      "screen": { "route": "#/m3", "what": "구버전 오분류 건수와 내역" },   // dod·module 행은 필수
      "note": "구현 메모(선택)" }
  ],
  "run": { "at": "…", "cmd": "…", "pass": 2, "fail": 0, "results": { "<테스트 이름>": "pass|fail|todo|skip" } }  // trace.mjs 가 씀
}
```
덮개 조건: 모든 DoD 번호, 모든 모듈, 모든 judgment 결정이 어느 행에든 나와야 한다.

## .fde/checkout-YYYYMMDD.json — `fde-checkout/1` (`render.mjs checkout`)

```jsonc
{
  "schema": "fde-checkout/1", "practiceId": "00017", "date": "2026-11-29", "endTime": "17:40",
  "promise": "<체크인 promise 원문 그대로>",
  "results": [                                         // 체크인 done 항목마다 정확히 한 번, 원문 그대로
    { "done": "<체크인 done 원문>", "status": "충족|부분|미충족",
      "gap": "부분·미충족이면 무엇이 모자란가",
      "evidence": [{ "kind": "file|test|url|screen|command", "ref": "경로·라우트·URL", "note": "한 줄" }] }  // 충족·부분이면 1개 이상
  ],
  "delivery": { "submittedTo": "선임 FDE", "submittedAt": "17:30",
                "acceptance": "수용|제안 상태|응답 없음|반려",
                "acceptedBy": "수용일 때 필수", "acceptanceEvidence": "받은 사람의 실제 답 (침묵·읽음 불가)",
                "used": "사용됨|미사용|관찰 전" },     // 수용 아니면 '사용됨' 불가
  "renegotiation": {                                   // 충족 아닌 결과가 있으면 필수
    "original": "<체크인 promise 원문>", "impact": "영향",
    "options": [{ "label": "범위 축소", "effect": "…" }, { "label": "연기", "effect": "…" }],
    "recommend": "학습자의 추천", "decideBy": "결정 기한", "decider": "누가 정하나",
    "state": "제안|합의", "agreedBy": "합의일 때 필수" },
  "aiClaims": [{ "claim": "AI 가 말한 완료", "actual": "실제 결과", "match": false, "fix": "불일치면 고친 경계·관찰" }],
  "provisional": [{ "id": "D3", "assumeNow": "…", "unblockBy": "…" }],   // decisions 의 임시 결정 전부
  "learned": [{ "fact": "새로 안 사실", "changes": "그래서 달라진 다음 판단" }],   // 1개 이상
  "tomorrow": { "first": "다음 첫 약속 후보", "why": "이유" }
}
```
서술 칸은 80자 이내다. 다음 칸은 원문 사본이라 길이 제한에서 제외한다: `promise`·`done`·`original`·`ref`.

## .fde/defend-YYYYMMDD.json — `fde-defend/1` (`defend.mjs`)

```jsonc
{
  "schema": "fde-defend/1", "practiceId": "00017", "date": "2026-11-29",
  "rounds": [                                          // 6개 이상, 역할마다 2개 이상
    { "id": "Q2", "role": "고객 실무 책임자|선임 FDE", "q": "질문",
      "target": { "decision": "D3" },                  // decision · evidence · topic 중 1개 이상
      "answer": "학습자 문장", "verdict": "pass|weak", "missing": "weak 일 때 빠진 것",
      "retry": { "answer": "재답변", "verdict": "pass|weak" } }
  ],
  "nextActions": [{ "action": "보강할 것", "why": "이유", "from": "Q5" }]   // 끝까지 weak 가 있으면 필수
}
```
모든 결정에 질문이 하나 이상 있어야 한다. 임시 결정에는 고객 실무 책임자 질문이 반드시 하나 있어야 한다.

## .fde/pitch.json — `fde-pitch/1` (`pitch.mjs`)

```jsonc
{
  "schema": "fde-pitch/1", "practiceId": "00017", "title": "…", "audience": "재경팀장", "date": "2026-11-29",
  "slides": [                                          // problem → evidence → decision → demo → verify → risk → ask (각 1장 이상, 순서 고정)
    { "kind": "problem", "title": "…", "points": [{ "text": "70자 이내", "source": "00002|D1|T1|DOD2|추정" }], "notes": "발표자 메모" },
    { "kind": "decision", "title": "…", "quotes": [{ "decision": "D1", "text": "<decisions.json 의 why 원문>" }] },
    { "kind": "demo", "title": "…", "demo": { "url": "배포 URL(선택)", "steps": [{ "route": "#/m3", "do": "무엇을 하면", "see": "무엇이 보인다" }] } },
    { "kind": "ask", "title": "…", "asks": [{ "what": "받을 결정·자료", "who": "누구", "deadline": "기한" }] }
  ],
  "memo": { "subject": "…", "background": "…", "proposal": "…",
            "effects": [{ "text": "…", "source": "T1" }], "costs": ["…"], "risks": ["…"],
            "ask": [{ "what": "…", "who": "…", "deadline": "…" }] }
}
```
렌더러가 자동으로 넣는 것: verify 슬라이드의 추적 통계, risk 슬라이드와 품의서 위험 칸의 임시 결정·실패 테스트·수용 상태.
