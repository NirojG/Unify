import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const context={window:{}};
vm.runInNewContext(await readFile(new URL("../shared/ai-text.js",import.meta.url),"utf8"),context);
const normalise=context.window.UnifyAIText.normaliseReply;
const cases=[
  ["Hello\n1. First\n2. Second", "Hello\n1. First\n2. Second"],
  [String.raw`Hello\n1. First\n2. Second`, "Hello\n1. First\n2. Second"],
  [String.raw`Hello\\n1. First\\n2. Second`, "Hello\n1. First\n2. Second"],
  [String.raw`Hello\r\n1. First`, "Hello\n1. First"],
  ["Hello/n1. First/n2) Second", "Hello\n1. First\n2) Second"],
  ["Hello/n- First/n* Second", "Hello\n- First\n* Second"],
  [String.raw`Moi 🌍\nKiitos`, "Moi 🌍\nKiitos"],
  [String.raw`Use \`\n\` literally`, String.raw`Use \`\n\` literally`],
  ["```js\nconst newline = '\\n';\n```", "```js\nconst newline = '\\n';\n```"],
  [String.raw`Open C:\new\notes.txt`, String.raw`Open C:\new\notes.txt`],
  ["https://example.test/n1.2/path", "https://example.test/n1.2/path"],
  ["The variable n1 is useful; /normal stays.", "The variable n1 is useful; /normal stays."],
  ["<img src=x onerror=alert(1)>", "<img src=x onerror=alert(1)>"],
];
for (const [input,expected] of cases) assert.equal(normalise(input),expected);
console.log(`Passed ${cases.length} AI reply text checks. Replies remain plain text.`);
