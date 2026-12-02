# 산출물 JSON 규격 — fixtures · trace · pitch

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
      "req": { "decision": "D1", "dod": 2 },          // dod(번호) · evidence(자료번호) · decision(ID) · rule(스펙 규칙 ID, 예 M1-2) 중 1개 이상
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

## .fde/pitch.json — `fde-pitch/1` (`pitch.mjs`)

```jsonc
{
  "schema": "fde-pitch/1", "practiceId": "00017", "title": "…", "audience": "재경팀장", "date": "2026-11-29",
  "slides": [                                          // problem → evidence → decision → demo → verify → risk → ask (각 1장 이상, 순서 고정)
    { "kind": "problem", "title": "…", "points": [{ "text": "70자 이내", "source": "00002|D1|T1|DOD2|추정" }], "notes": "발표자 메모" },
    { "kind": "decision", "title": "…", "quotes": [{ "decision": "D1", "text": "<결정 기록의 > 사용자 문장 원문>" }] },
    { "kind": "demo", "title": "…", "demo": { "url": "배포 URL(선택)", "steps": [{ "route": "#/m3", "do": "무엇을 하면", "see": "무엇이 보인다" }] } },
    { "kind": "ask", "title": "…", "asks": [{ "what": "받을 결정·자료", "who": "누구", "deadline": "기한" }] }
  ],
  "memo": { "subject": "…", "background": "…", "proposal": "…",
            "effects": [{ "text": "…", "source": "T1" }], "costs": ["…"], "risks": ["…"],
            "ask": [{ "what": "…", "who": "…", "deadline": "…" }] }
}
```
렌더러가 자동으로 넣는 것: verify 슬라이드의 추적 통계, risk 슬라이드와 품의서 위험 칸의 임시 결정·실패 테스트.
