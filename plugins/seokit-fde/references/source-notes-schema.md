# source-notes.json 규격 (`fde-source-notes/1`) — 원천 자료 판독 노트

fde-brief 의 판독 서브에이전트가 쓰고, 요약 작성 서브에이전트가 brief.json 에 합친다. 사람에게 보여 주는 산출물이 아니라 중간 재료다.

```jsonc
{
  "schema": "fde-source-notes/1",
  "root": "~/aidp-refs/client-project-references/<domain>/<repo>",
  "files": [
    {
      "path": "리포 기준 경로",
      "kind": "meeting | interview | sheet | csv | code | doc",
      "read": "full | head",                 // head = 앞부분만 (대용량 CSV 등). 어디까지 읽었는지 note 에
      "summary": "이 파일이 무엇인가 2문장",
      "structure": "CSV/TSV/시트면 컬럼 목록·행 수·키 컬럼, 문서면 목차 요지",
      "facts": [{ "text": "구현·판단에 쓰일 사실", "loc": "L120-135" }],          // 파일당 3~12개
      "supports": [{ "evidenceId": "00003", "loc": "L88", "match": "일치 | 다름", "note": "원본이 말하는 것" }],
      "conflicts": [{ "topic": "", "mdSays": "", "sourceSays": "", "loc": "", "impact": "" }],
      "pii": "이 파일에 있는 개인정보 종류 (옮기지 말 것)"
    }
  ]
}
```

- `loc` 는 반드시 다시 찾아갈 수 있는 위치(`L123`, `L120-135`, `행 5`, `컬럼 channel_code`).
- 실습 문서의 자료 관리번호(evidence id)와 대조해 `supports` 를 채운다 — 그게 이 노트의 핵심 목적이다.
- 개인정보·실거래 원문을 노트에 옮기지 않는다.
