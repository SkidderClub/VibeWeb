import test from "node:test";
import assert from "node:assert/strict";
import { isWinter } from "../js/snow.js";

test("snow falls from December to the end of February", () => {
  const winter = [[2026, 11, 1], [2026, 11, 28], [2027, 0, 15], [2028, 1, 29]];
  const other = [[2026, 10, 30], [2027, 2, 1], [2027, 6, 1]];
  for (const day of winter) assert.equal(isWinter(new Date(...day)), true);
  for (const day of other) assert.equal(isWinter(new Date(...day)), false);
});
