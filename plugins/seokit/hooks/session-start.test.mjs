import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("./session-start.mjs", import.meta.url));

test("session-start: 어느 폴더에서든 rules.md 를 additionalContext 로 넣는다", () => {
  const out = JSON.parse(execFileSync("node", [HOOK], { cwd: "/", input: "{}" }).toString());
  assert.equal(out.hookSpecificOutput.hookEventName, "SessionStart");
  for (const h of ["## 기록", "## 만들기와 끝", "/adr", "/c4", "/handoff"]) assert.match(out.hookSpecificOutput.additionalContext, new RegExp(h));
});
