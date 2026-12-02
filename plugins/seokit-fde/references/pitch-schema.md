# pitch.json 규격 — `fde-pitch/3`

검사 규칙의 단일 출처는 `scripts/pitch.mjs` 다. 이 문서와 스크립트가 다르면 스크립트가 맞다. 값은 한국어, 키는 영어로 쓴다.
`fde-pitch/1`·`/2` 는 자동 변환하지 않고 거부한다. 빈 틀은 `node pitch.mjs init <dir>` 로 만든다.

## .fde/pitch.json

```jsonc
{
  "schema": "fde-pitch/3",
  "title": "발표 제목", "company": "고객 이름(12자, 오른쪽 위 표시)", "audience": "운영팀장", "date": "2026-12-03",
  "sources": {                                   // 출처 장부: 키 → 그 자료가 말하는 사실 한 줄
    "00002": "운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다",
    "회의록1": "12/1 회의 — 쿠폰 부담 주체는 아직 정하지 않았다"
  },                                             // D 로 시작하는 키는 결정 ID 와 겹쳐서 금지
  "slides": [        // problem → evidence → demo → verify → ask. 필수는 problem·ask. decision·risk 는 자동이라 쓰면 거부
    { "kind": "problem", "title": "결론 한 문장 8~32자",
      "visual": { "type": "number", "items": [          // 1~3개
        { "label": "하루 수작업(12자)", "text": "6", "unit": "시간", "source": "00002" },   // CSV 밖 숫자: sources 문장에 그 숫자가 있어야 한다. 없으면 "추정"
        { "label": "누락 주문", "unit": "건", "data": { "file": "seed/orders.csv", "op": "count", "where": [{ "column": "상태", "eq": "누락" }] } } ] },
      "body": { "text": "40자 이내 한 줄(선택)", "source": "00002|D0001|추정" },
      "notes": "발표자 메모 (N 키)" },
    { "kind": "evidence", "title": "…",
      "visual": { "type": "bar", "data": { "file": "seed/orders.csv", "op": "sum", "column": "금액", "groupBy": "채널", "top": 5 },
                  "unit": "원", "scale": "만", "highlight": "쿠팡" } },   // 2~7개, 이름 10자. highlight 기본값은 가장 큰 막대
    { "kind": "evidence", "title": "…",
      "visual": { "type": "line", "data": { "file": "seed/orders.csv", "op": "count", "groupBy": "날짜" } } },   // 3~31점, 이름순
    { "kind": "evidence", "title": "…",
      "visual": { "type": "flow", "nodes": [{ "label": "주문" }, { "label": "검수" }, { "label": "발주" }],       // 2~6칸, 8자
                  "block": { "after": 1, "reason": "중복 차단" } } },     // after 번째 칸(0부터) 다음에서 막는다. 14자
    { "kind": "demo", "title": "…", "url": "배포 URL(선택)", "steps": [{ "route": "#/m3(선택, 24자)", "do": "18자", "see": "18자" }] },  // 2개 이상
    { "kind": "verify", "title": "…", "visual": { "type": "number", "items": [{ "label": "통과한 시험", "text": "12", "unit": "개", "source": "추정" }] } },
    { "kind": "ask", "title": "…", "asks": [{ "what": "24자", "who": "14자", "deadline": "12자" }] }
  ],
  "risks": [{ "text": "남은 위험 60자", "plan": "대안 40자(선택)" }],   // 위험 장에 R1, R2… 로 자동 표시
  "mitigations": { "D0003": "임시 결정의 대안 40자" },               // 임시 결정에만
  "featured": ["D0001", "D0004"],                                    // 본문이 15장을 넘을 때만. 사용자가 고른다
  "notesFor": { "D0001": "자동 장의 발표자 메모", "risk": "…" }
}
```

- 모든 문자열에 `(채울 것)` 이 남아 있으면 렌더를 거부한다(`init` 이 만든 빈 틀).
- `data.op`: `count` · `sum` · `avg` · `min` · `max` · `distinct`. `where` 조건: `eq` · `ne` · `in` · `gt` · `gte` · `lt` · `lte` 중 하나씩(여러 개는 모두 만족). 파일은 과제 폴더 안의 CSV(UTF-8·EUC-KR)만.
- 숫자가 아닌 값·없는 열은 오류다. 빈 값은 빼되 개수를 출처에 표시한다. `top` 은 `sum`·`count` 에만 쓴다.
- 자동 장: 결정(`decisions/*.md` 의 확정 결정마다 1장, `>` 사용자 문장 원문 그대로 · 긴 원문은 이어지는 장, 이어 붙이면 원문과 같다) · 위험 요약(임시 결정 수·남은 위험 수)과 항목(장당 3개 이하) · 부록. 확정 결정이 없으면 "아직 확정한 결정이 없다" 1장.
- 본문 15장을 넘으면 `featured` 필수, 넘지 않으면 `featured` 금지.

## .fde/brand.json (선택)

```jsonc
{ "name": "CNTV", "color": "#BD2226", "accent": "#1F1C1C", "blocked": "#BD2226", "logo": "design/logo.svg" }
```
`color` 는 이름·로고 자리에만, `accent` 는 강조한 막대와 선에, `blocked` 는 차단·임시 결정에만 쓴다. 흰 바탕 대비 4.5:1 이상이어야 한다. 없으면 무채색이고 오른쪽 위에 `company` 를 쓴다.

## .fde/pitch-fit.json (`pitch-fit.mjs` 가 씀)

`{ schema, sha, at, slides, errors }`. headless Chrome 으로 장마다 넘침·24px 미만 글자(출처·쪽번호 제외)·겹침을 잰 결과. `sha` 가 지금 HTML 과 다르거나 `errors` 가 있으면 `pitch.mjs check` 가 실패한다. 글꼴이 다른 컴퓨터에서는 줄바꿈이 달라질 수 있으므로 **발표할 컴퓨터에서 다시 돌린다.**
