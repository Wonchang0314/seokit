# 꺼 둔 것

이 폴더는 플러그인이 읽지 않는다(Claude Code 는 `agents/`·`skills/` 만 읽는다). 지우지 않고 보관만 한다.

| 파일 | 무엇 | 끈 날 |
|---|---|---|
| `api-scaffold.md` | OpenAPI 스펙으로 도메인 API 모듈(api/types/queryKeys/queries)을 만들고 증분 반영하는 agent. openapi-typescript + TanStack Query 프로젝트 전용 | 2026-12-03 |
| `scripts/fetch-spec.mjs` · `fetch-spec.test.mjs` | api-scaffold 가 쓰는 스펙 탐색·생성 스크립트와 테스트 | 2026-12-03 |

## 다시 켜기

```bash
cd plugins/seokit-dev
git mv disabled/api-scaffold.md agents/
mkdir -p scripts && git mv disabled/scripts/fetch-spec.mjs disabled/scripts/fetch-spec.test.mjs scripts/
```

api-scaffold 는 `${CLAUDE_PLUGIN_ROOT}/scripts/fetch-spec.mjs` 를 부르므로 두 파일을 함께 옮긴다. README 구조 트리도 같이 고친다.
