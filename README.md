# seokit

Claude Code 플러그인 마켓플레이스. 플러그인 둘을 담는다.

| 플러그인 | 무엇 | 문서 |
|---|---|---|
| `seokit-dev` | 개발 작업 흐름 — TDD, 크기에 맞춘 리뷰 반복(review-loop), 코드와 문서를 함께 바꾸게 하는 훅, 추천 표시 없는 설계 질문 | [README](plugins/seokit-dev/README.md) |
| `seokit-consulting` | FDE·컨설팅 작업 흐름 — 자료 요약, 모듈 스펙, 사용자 말로 쓰는 결정 기록, HANDOFF 게시판, 1쪽 보고 메모, 발표 슬라이드. 코드 작업은 `seokit-dev` 를 쓴다 | [README](plugins/seokit-consulting/README.md) |

## 설치

```
/plugin marketplace add Wonchang0314/seokit
/plugin install seokit-dev@seokit
/plugin install seokit-consulting@seokit
```

옛 이름(`seokit-frontend@frontend-development-plugin`, `seokit-fde@frontend-development-plugin`)으로 설치했다면 지우고 위 이름으로 다시 설치한다. `enabledPlugins` 키도 바뀐다.

## 레포 구조

```
.claude-plugin/marketplace.json   마켓플레이스 정의
.claude/docs-map.md               이 레포의 코드↔문서 대응표 (seokit-dev 훅이 이 레포에서도 켜진다)
plugins/seokit-dev/               개발 플러그인
plugins/seokit-consulting/        FDE·컨설팅 플러그인
docs/research/                    플러그인 설계 근거 리서치 (notes/ 노트, reports/ 보고서). 설치되지 않는다
```

## 테스트

```bash
node --test 'plugins/seokit-dev/hooks/*.test.mjs' 'plugins/seokit-dev/disabled/scripts/*.test.mjs' 'plugins/seokit-consulting/scripts/*.test.mjs'
```
