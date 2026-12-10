import assert from "node:assert/strict";
import test from "node:test";
import { updateYear } from "../dist/modules/library/library.schema.js";

test("os textos anuais ocupam somente as 24 casas e são opcionais no PUT antigo", () => {
  const year = { revision: 0, squares: {}, letters: {}, colors: {}, monthly: {}, rounds: {} };
  const cells = Array.from({ length: 25 }, (_, i) => i).filter((i) => i !== 12);
  const squareLabels = Object.fromEntries(cells.map((i) => [i, "  Texto " + i + "  "]));
  assert.equal(updateYear.parse({ ...year, squareLabels }).squareLabels[24], "Texto 24");
  assert.equal(Object.hasOwn(updateYear.parse(year), "squareLabels"), false);
  for (const invalid of [{ 12: "Centro" }, { 25: "Outra casa" }, { "01": "Alias" }, { 0: " " }, { 0: "a".repeat(301) }])
    assert.equal(updateYear.safeParse({ ...year, squareLabels: invalid }).success, false);
});
