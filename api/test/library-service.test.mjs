import assert from "node:assert/strict";
import test from "node:test";
import { LibraryService } from "../dist/modules/library/library.service.js";

test("valida a atualização de leituras antigas com o progresso da revisão corrente", async () => {
  const entry = {
    id: "a1234567-1234-4123-8123-123456789abc",
    format: "physical",
    days: [],
    finished: null,
    rating: null,
    favorite: false,
    review: "",
  };
  const progress = {
    id: entry.id,
    started: "2026-10-01",
    currentPage: 30,
    totalPages: 60,
    progressPercent: 50,
  };
  const library = new LibraryService({
    async save(owner, id, revision, fields, prepare) {
      assert.equal(owner, "leitora");
      assert.equal(id, "livro");
      assert.equal(revision, 4);
      return { ...fields, readings: prepare([progress]) };
    },
  });
  const changes = {
    status: "reading",
    revision: 4,
    tags: [],
    plannedYears: [],
  };
  const save = (fields) =>
    library.save("leitora", "livro", {
      ...changes,
      readings: [{ ...entry, ...fields }],
    });
  const saved = await save({ currentPage: 45 });
  assert.equal(saved.readings[0].progressPercent, 75);
  assert.equal(saved.readings[0].started, progress.started);
  const ebook = await save({
    format: "ebook",
    currentPage: null,
    totalPages: null,
    progressPercent: 42.5,
  });
  assert.equal(ebook.readings[0].currentPage, null);
  assert.equal(ebook.readings[0].totalPages, null);
  assert.equal(ebook.readings[0].progressPercent, 42.5);
  const paginated = await save({
    format: "ebook",
    currentPage: 30,
    progressPercent: 99,
  });
  assert.equal(paginated.readings[0].progressPercent, 50);
  assert.equal((await save({ started: null })).readings[0].started, null);
  await assert.rejects(save({ totalPages: 20 }), (e) => e.kind === "invalid");
  await assert.rejects(
    save({ days: ["2026-09-30"] }),
    (e) => e.kind === "invalid",
  );
});
