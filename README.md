# seokit

Claude Code 플러그인 마켓플레이스. 플러그인 하나(`seokit`)를 담는다.

| 플러그인 | 무엇 | 문서 |
|---|---|---|
| `seokit` | 기록을 정한 모양으로 — ADR(`/adr`), C4 그림(`/c4`), HANDOFF 게시판(`/handoff`). 비즈니스 장표 지침서(`writing-deck`)와 테스트·코드·화면 쓰는 법 스킬, 모든 레포에 넣는 세션 규칙(`rules.md`) | [README](plugins/seokit/README.md) |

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
docs/adr/                         이 플러그인의 결정 기록 (adr.mjs 형식). 설치되지 않는다
docs/research/                    플러그인 설계 근거 리서치 (notes/ 노트, reports/ 보고서). 설치되지 않는다
```

## 테스트

```bash
node --test 'plugins/seokit/scripts/*.test.mjs' 'plugins/seokit/hooks/*.test.mjs'
```
