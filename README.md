# seokit

Claude Code 플러그인 마켓플레이스. 플러그인 하나(`seokit`)를 담는다.

| 플러그인 | 무엇 | 문서 |
|---|---|---|
| `seokit` | FDE 작업 흐름(컨설팅 + 개발) — FRAME.md 나침반과 `/fde` 지휘자, 자료 요약, 모듈 스펙, 사용자 말로 쓰는 결정 기록, HANDOFF 게시판, 1쪽 보고 메모, 발표 슬라이드. 모든 레포에 세션 규칙(`rules.md`)을 넣고, 테스트·코드 쓰는 법을 스킬로 둔다 | [README](plugins/seokit/README.md) |

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit@seokit
```

옛 이름(`seokit-dev@seokit`, `seokit-consulting@seokit`, 그 전의 `…@frontend-development-plugin`)으로 설치했다면 지우고 위 이름으로 다시 설치한다. `enabledPlugins` 키도 바뀐다.

## 레포 구조

```
.claude-plugin/marketplace.json   마켓플레이스 정의
plugins/seokit/                   플러그인
docs/research/                    플러그인 설계 근거 리서치 (notes/ 노트, reports/ 보고서). 설치되지 않는다
```

## 테스트

```bash
node --test 'plugins/seokit/scripts/*.test.mjs' 'plugins/seokit/hooks/*.test.mjs' 'plugins/seokit/disabled/scripts/*.test.mjs'
```
