# pitch.json 규격 — `fde-pitch/4`

(schema 이름의 `fde-` 는 이미 쓴 pitch.json 과 맞추려고 그대로 둔다. 결정 ID 는 `ADR-0001` 이고, 옛 과제의 `D0001` 도 읽는다.)

검사 규칙의 단일 출처는 `scripts/pitch.mjs` 다. 이 문서와 스크립트가 다르면 스크립트가 맞다. 값은 한국어, 키는 영어로 쓴다.
`fde-pitch/1`·`/2`·`/3` 은 자동 변환하지 않고 거부한다. 빈 틀은 `node pitch.mjs init <dir> [customer|internal]` 로 만든다.
렌더하면 `pitch/index.html`(화면)과 `pitch/script.md`(대본: 장마다 말할 것 · 질문 대비 · 근거), `pitch/presenter.html`(발표자 화면)이 함께 생긴다. 발표자 화면에서 고친 대본은 이 파일의 `notes`·`notesFor` 에 바로 저장된다(seokit docs/adr/0004).

## .fde/pitch.json — 고객사용(`customer`)

```jsonc
{
  "schema": "fde-pitch/4",
  "frame": "customer",                              // customer | internal — 필수
  "title": "표지 제목 32자 이내", "project": "표지·마무리 상단의 프로젝트 이름(24자, 강조색)", "subtitle": "짧은 부제 20자(선택)",
  "company": "고객 이름(12자, 오른쪽 위 — 로고가 있으면 로고)", "audience": "고객사 운영팀장", "date": "2026-12-10",
  "sources": {                                      // 출처 장부: 키 → 그 자료가 말하는 사실 한 줄. 화면에는 나오지 않고 대본의 근거 칸으로 간다
    "00002": "운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합치고, 한 건을 5번 다시 적는다"
  },                                                // D 로 시작하는 키는 결정 ID 와 겹쳐서 금지
  "slides": [        // company → problem → solution → demo → closing. 필수는 problem·closing. 표지는 자동
    { "kind": "company", "section": "01 회사와 문제(20자, 선택 — 회색 머리말)", "title": "결론 한 문장 8~32자",
      "visual": { "type": "logos", "items": ["쿠팡", "자사몰"] },           // 1~12개, brand.json 에 확인한 로고가 있는 이름만
      "notes": { "say": "말할 것", "qa": ["예상 질문 → 답할 근거"], "basis": ["근거 덧붙임(선택)"] } },
    { "kind": "problem", "title": "…",
      "visual": { "type": "pain",
        "number": { "text": "×5", "source": "00002" },                     // 하나. label 은 선택(제목이 이미 말하면 뺀다). data 로 CSV 계산도 된다
        "strip": [{ "label": "가져오기", "count": 1 }, { "label": "다시 적기", "count": 5, "pain": true }] } },   // 2~4묶음, 이름 8자, 칸 모두 10개 이하. pain 묶음과 아닌 묶음이 모두 있어야. count 는 칸 수 — 크기만 보여 주는 그림이라 출처를 대조하지 않는다
    { "kind": "solution", "title": "…",
      "visual": { "type": "change", "steps": [                             // 1~5단계. 클릭마다 한 단계 + 마지막에 전체 흐름
        { "name": "주문 자동 수집(10자 — 고객이 얻는 것)", "before": "예전 방식 18자(취소선)", "after": "새 방식 18자" } ] } },   // 지금/이제 라벨 금지
    { "kind": "demo", "title": "…", "shots": [                             // 1~6장, 캡처마다 클릭 한 번. 또는 "steps": [{ do, see }] (2개 이상)
        { "image": "shots/orders.png", "focus": [{ "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.1 }] } ] },   // png 만. focus 1~2곳, 화면 크기에 대한 비율
    { "kind": "closing", "title": "…", "asks": [{ "what": "24자", "who": "14자", "deadline": "12자" }] }   // asks 는 선택
  ],
  "risks": [{ "text": "남은 위험 60자", "plan": "대안 40자(선택)" }],   // 대본의 "발표 전 숙지" 칸에 R1, R2… 로 자동 표시
  "mitigations": { "ADR-0003": "임시 결정의 대안 40자" },                 // 임시 결정에만
  "notesFor": { "cover": { "say": "…" }, "ADR-0001": { "say": "…" }, "risk": { "say": "…" } }
}
```

- 고객사용 틀에는 `evidence`·`ask`·`verify` 장이 없다(근거는 회사·문제 장 대본과 질문 대비로, 요청은 마무리 장 `asks` 로, 검증 결과는 `notes.qa` 로). `featured` 도 쓰지 않는다.
- **부록이 없다**(seokit docs/adr/0002). 확정 결정(원문 그대로)·임시 결정 전부·`risks` 는 화면에 그리지 않고 `pitch/script.md` 끝의 "발표 전 숙지" 칸에 자동으로 실린다. 발표자가 뺄 수 없다. `notesFor` 의 결정 ID·`risk` 대본도 그 칸에 붙는다.

## .fde/pitch.json — 내부 검토용(`internal`)

```jsonc
{
  "schema": "fde-pitch/4", "frame": "internal",
  "title": "발표 제목", "company": "고객 이름", "audience": "운영팀장", "date": "2026-12-03",
  "sources": { "00002": "운영팀 인터뷰 — 9채널 주문을 매일 6시간 손으로 합친다" },
  "slides": [        // problem → evidence → demo → verify → ask. 필수는 problem·ask. decision·risk 는 자동이라 쓰면 거부
    { "kind": "problem", "title": "결론 한 문장 8~32자",
      "visual": { "type": "number", "items": [                            // 1~3개
        { "label": "하루 수작업(12자)", "text": "6", "unit": "시간", "source": "00002" },   // CSV 밖 숫자: sources 문장에 그 숫자가 있어야 한다. 없으면 "추정"
        { "label": "누락 주문", "unit": "건", "data": { "file": "seed/orders.csv", "op": "count", "where": [{ "column": "상태", "eq": "누락" }] } } ] },
      "body": { "text": "40자 이내 한 줄", "reason": "그림 읽기", "source": "00002|ADR-0001|추정" },   // 예외: reason 은 그림 읽기|정리 화면. 화면에 나오지 않는다
      "notes": { "say": "말할 것", "qa": ["질문 대비"] } },
    { "kind": "evidence", "title": "…",
      "visual": { "type": "bar", "data": { "file": "seed/orders.csv", "op": "sum", "column": "금액", "groupBy": "채널", "top": 5 },
                  "unit": "원", "scale": "만", "highlight": "쿠팡" } },   // 2~7개, 이름 10자. highlight 기본값은 가장 큰 막대
    { "kind": "evidence", "title": "…",
      "visual": { "type": "line", "data": { "file": "seed/orders.csv", "op": "count", "groupBy": "날짜" } } },   // 3~31점, 이름순
    { "kind": "evidence", "title": "…",
      "visual": { "type": "flow", "nodes": [{ "label": "주문" }, { "label": "검수" }, { "label": "발주" }],       // 2~6칸, 8자
                  "block": { "after": 1, "reason": "중복 차단" } } },     // after 번째 칸(0부터) 다음에서 막는다. 14자
    { "kind": "demo", "title": "…", "url": "배포 URL(선택)", "steps": [{ "route": "#/m3(선택, 24자)", "do": "18자", "see": "18자" }] },  // 2개 이상, 또는 shots
    { "kind": "verify", "title": "…", "visual": { "type": "number", "items": [{ "label": "통과한 시험", "text": "12", "unit": "개", "source": "추정" }] } },
    { "kind": "ask", "title": "…", "asks": [{ "what": "24자", "who": "14자", "deadline": "12자" }] }
  ],
  "risks": [], "mitigations": {},
  "featured": ["ADR-0001", "ADR-0004"],                                    // 본문이 15장을 넘을 때만. 사용자가 고른다
  "notesFor": { "ADR-0001": { "say": "…" }, "risk": { "say": "…" } }
}
```

- 내부 검토용 틀에는 `company`·`solution`·`closing` 장이 없다.
- 자동 장: 결정(`docs/adr/*.md` 의 채택 결정마다 1장, `>` 사용자 문장 원문 그대로 · 긴 원문은 170자 단위로 이어지는 장, 이어 붙이면 원문과 같다) · 위험 요약(임시 결정 수·남은 위험 수)과 항목(장당 3개 이하). 부록은 없다(seokit docs/adr/0003). 확정 결정이 없으면 "아직 확정한 결정이 없다" 1장.
- 본문 15장을 넘으면 `featured` 필수, 넘지 않으면 `featured` 금지. 고르지 않은 확정 결정은 `pitch/script.md` 끝의 "발표 전 숙지" 칸에 원문 그대로 자동으로 실리고, 마지막 결정 장에는 "확정 결정 외 n건"만 남는다.

## 두 틀 공통

- 화면에 남는 것: 제목, 시각 요소, 짧은 라벨, `section` 머리말(회색), 쪽 번호. 장 종류 라벨·출처 줄·추정 표시는 화면에 없다.
- `notes` 는 `{ say, qa?, basis? }`. `say` 에 내부 번호(`D0141`·`T500003` 처럼 D·T 뒤 숫자 4자리 이상)가 있으면 거부한다 — `qa` 에만 쓴다. 근거 칸은 렌더러가 `sources` 문장·CSV 집계·결정 기록·추정 표시·가정한 로고로 채우고, `basis` 는 그 뒤에 붙는다.
- 모든 문자열에 `(채울 것)` 이 남아 있으면 렌더를 거부한다(`init` 이 만든 빈 틀).
- `data.op`: `count` · `sum` · `avg` · `min` · `max` · `distinct`. `where` 조건: `eq` · `ne` · `in` · `gt` · `gte` · `lt` · `lte` 중 하나씩(여러 개는 모두 만족). 파일은 과제 폴더 안의 CSV(UTF-8·EUC-KR)만.
- 숫자가 아닌 값·없는 열은 오류다. 빈 값은 빼되 개수를 근거에 표시한다. `top` 은 `sum`·`count` 에만 쓴다.
- 클릭 단계(`change`·`shots`)는 같은 쪽 번호의 화면 여러 장으로 그린다. 넘침 검사·인쇄는 화면마다 한다. 장 수(15장 상한)는 한 장으로 센다.
- 시연 캡처는 원래 비율 그대로 본문 칸(1136×480 안)에 맞추고 확대하지 않는다. 포커스 밖은 어둡게 덮고, 포커스 자리를 확대한 돋보기 카드를 점선으로 잇는다. 포커스가 화면 위쪽 절반이면 카드는 아래, 아래쪽이면 위.

## .fde/brand.json (선택)

```jsonc
{ "name": "CNTV", "color": "#BD2226", "logo": "design/logo.svg",
  "channels": [ { "name": "쿠팡", "logo": "design/logos/coupang.svg" },
                { "name": "자사몰", "logo": "design/logos/cafe24.svg", "assumed": "카페24 로고로 가정" } ] }
```
- 강조색은 하나: `accent`(선택), 없으면 `color`. 고객 로고·사이트에서 확인한 색만 쓰고, 흰 바탕 대비 4.5:1 이상이어야 한다. 아픈 곳·핵심 숫자·강조 막대와 선·차단 표시·임시 결정 태그와 표지·마무리 상단의 프로젝트 이름에 쓰인다. 제목 위 머리말과 오른쪽 위 고객 이름은 회색이다.
- `blocked` 는 없앴다(쓰면 거부). 브랜드 파일이 없으면 강조색도 무채색이다.
- `channels`: 로고 묶음(`logos`)에 쓸 확인한 로고 세트. 이름 12자, 과제 폴더 안의 svg·png. 확인되지 않은 대응은 `assumed`(40자)에 적으면 대본의 근거 칸에 나온다. 회사 로고(`logo`)도 `name` 으로 로고 묶음에 쓸 수 있다.

## 뜻 덩어리 묶기 `{{ }}`

화면에 나오는 글(제목·부제·본문·라벨·시연 단계·요청·흐름도 칸·전후 비교 칸)에서 `{{매출 전표}}` 처럼 감싼 말은 한 줄 안에서 갈리지 않는다(`<span class="nw">`). 괄호는 화면·글자 수·대본·독자 꾸러미에 나오지 않는다. 짝이 맞지 않으면 거부한다. 너무 길게 묶으면 칸을 넘치니 두세 어절까지만 묶는다.

## .fde/pitch-fit.json (`pitch-fit.mjs` 가 씀)

`{ schema, sha, at, slides, errors, wrap }`. `wrap` 은 한국어 줄바꿈 점검 결과(문장 목록)로, `check` 를 막지 않고 알리기만 한다. headless Chrome 으로 화면마다 넘침·24px 미만 글자(머리말·쪽번호 제외)·겹침을 잰 결과. `sha` 는 대본(`<aside class="notes">`)을 뺀 HTML 의 것이다(대본만 고치면 다시 잴 필요 없음). 그 `sha` 가 지금 HTML 과 다르거나 `errors` 가 있으면 `pitch.mjs check` 가 실패한다. `check` 는 `pitch/script.md`·`pitch/presenter.html` 이 지금 원천으로 다시 그린 것과 같은지도 본다. 글꼴이 다른 컴퓨터에서는 줄바꿈이 달라질 수 있으므로 **발표할 컴퓨터에서 다시 돌린다.**
