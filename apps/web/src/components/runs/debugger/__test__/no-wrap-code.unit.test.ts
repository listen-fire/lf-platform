import { readFileSync } from "node:fs";
import { join } from "node:path";

import { tokenizeDocument } from "@/components/movements/movement-language";

describe("the code view", () => {
  it("never wraps or cuts a code line: a long line scrolls sideways", () => {
    const source = readFileSync(join(__dirname, "..", "code-view.tsx"), "utf8");
    expect(source).not.toMatch(/\btruncate\b/);
    expect(source).not.toMatch(/whitespace-normal/);
    expect(source).not.toMatch(/\bbreak-/);
    expect(source).toMatch(/whitespace-pre /);
  });

  it("draws every character of a line, indentation included", () => {
    const text = 'function go(run: <manual-[:Invocations]->>) {\n  line = "Welcome ${run.Text}" # hi\n\n  write chat-[:messages]-> { text: line }\n}';
    expect(tokenizeDocument(text).map((tokens) => tokens.map((t) => t.text).join(""))).toEqual(text.split("\n"));
  });
});
