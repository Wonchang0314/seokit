#!/usr/bin/env bash
# seokit 평가 케이스를 돌린다: ./scripts/eval.sh [claude plugin eval 옵션...]
#
# 그냥 `claude plugin eval plugins/seokit/skills/<스킬>` 로 돌리면 두 가지가 막힌다.
#  1. 평가 샌드박스는 홈 폴더를 읽지 못한다. 플러그인이 ~/ 아래 있으면 스크립트(scripts/*.mjs)를 못 돌린다.
#  2. 스킬 폴더를 대상으로 주면 그 폴더가 플러그인 루트가 되어 ${CLAUDE_PLUGIN_ROOT}/scripts 가 틀리고,
#     rules.md(SessionStart 훅)도 실리지 않는다. 그리고 skills/ 안은 --eval-dir 로 줄 수 없다.
# 그래서 플러그인을 홈 밖 임시 폴더로 복사하고, skills/<스킬>/evals/* 를 evals/<스킬>/ 로 모아
# 플러그인 루트를 대상으로 돌린다. 원본은 건드리지 않는다.
#
# 예: ./scripts/eval.sh --runs 1 --ablation none          # 전부 한 번씩
#     ./scripts/eval.sh --case rewrite-module-2 --runs 1   # 케이스 하나
set -euo pipefail

SRC="$(cd "$(dirname "$0")/../plugins/seokit" && pwd)"
BASE="${SEOKIT_EVAL_TMP:-${TMPDIR:-/tmp}}"
case "$BASE" in "$HOME"/*) echo "SEOKIT_EVAL_TMP 는 홈 폴더 밖이어야 한다: $BASE" >&2; exit 2 ;; esac
WORK="$(mktemp -d "${BASE%/}/seokit-eval.XXXXXX")"

(cd "$SRC" && tar --exclude='evals/results' -cf - .) | (cd "$WORK" && tar xf -)
mkdir -p "$WORK/evals"
for d in "$WORK"/skills/*/evals; do
  [ -d "$d" ] || continue
  skill="$(basename "$(dirname "$d")")"
  mkdir -p "$WORK/evals/$skill"
  mv "$d"/* "$WORK/evals/$skill/"
  rmdir "$d"
done

echo "복사본: $WORK" >&2
cd "$WORK"
# 케이스의 scaffold 는 files/ 를 복사할 뿐이다. 스킬이 스크립트를 돌리고 파일을 고치므로 Bash·Write·Edit 를 허용한다.
claude plugin eval . --scaffold --trust-plugin --no-publish --allow-tools Bash Write Edit "$@"
echo "결과: $WORK/evals/results/" >&2
