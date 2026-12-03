// SessionStart: 모든 레포에서 작업 규칙(rules.md)을 세션 컨텍스트에 넣는다.
// matcher 를 두지 않아 compact 뒤 재주입도 이 훅에 기댄다.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const RULES = fileURLToPath(new URL("../rules.md", import.meta.url));

export function output(rules = readFileSync(RULES, "utf8")) {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: rules.trim() } });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    process.stdout.write(output());
  } catch {
    // 주입 실패로 세션을 막지 않는다
  }
}
