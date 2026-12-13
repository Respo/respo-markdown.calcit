import assert from "node:assert/strict";
import { $eq as equal } from "../js-out/$runtime.mjs";
import { scan_blocks, split_block, split_block_incremental } from "../js-out/respo-md.util.core.mjs";

const cases = [
  ["empty source", "", "hello", true],
  ["unfinished text", "hello", "hello world", true],
  ["text after newline", "hello\n", "hello\nworld", true],
  ["completed paragraph", "hello\n\n", "hello\n\nworld", true],
  ["open code block", "```js\nconst x = 1\n", "```js\nconst x = 1\n```\n", false],
  ["non-append edit", "hello", "changed", false],
];
for (const [name, before, after, incremental] of cases) {
  const result = split_block_incremental(before, after, split_block(before));
  assert.equal(result["incremental?"], incremental, name);
  assert.equal(equal(result.blocks, scan_blocks(after)), true, `${name}: full block equality`);
  console.log(`[ok] ${name}`);
}
