# 코드 → 문서 대응표

이 레포의 명세는 플러그인마다 README 다. `seokit-dev` 는 `plugins/seokit-dev/README.md` 의 구조 트리(파일별 한 줄 설명)와 흐름 요약, `seokit-consulting` 은 `plugins/seokit-consulting/README.md` 의 문서 셋·흐름·스크립트 표.

| 바뀐 코드 | 고칠 문서 |
|---|---|
| `plugins/seokit-dev/hooks/**`, `plugins/seokit-dev/skills/**`, `plugins/seokit-dev/agents/**`, `plugins/seokit-dev/disabled/**`, `plugins/seokit-dev/workflow.md`, `plugins/seokit-dev/SessionStart.md` — 파일 추가·삭제·이동, 역할 변경 | `plugins/seokit-dev/README.md` 구조 트리 |
| 문서 점검 훅 동작(opt-in 조건·차단 규칙) | `plugins/seokit-dev/README.md` + `plugins/seokit-dev/skills/update-docs/SKILL.md` |
| 선택지 질문 훅 동작(추천 표시 패턴·순서 섞기) | `plugins/seokit-dev/README.md` 흐름 요약 + `plugins/seokit-dev/SessionStart.md` |
| opt-in 직후 켜지는 훅·주입 시점 | `plugins/seokit-dev/skills/init/SKILL.md` 안내 단계 |
| `workflow.md` 단계 변경, `SessionStart.md` 규칙 변경 | `plugins/seokit-dev/README.md` 흐름 요약 |
| `plugins/seokit-consulting/scripts/**`, `plugins/seokit-consulting/skills/**` — 스킬·명령 추가·삭제, 산출물 변경 | `plugins/seokit-consulting/README.md` |
| 플러그인 추가·삭제·이름 변경 | `.claude-plugin/marketplace.json` + `README.md`(레포 최상위) |
