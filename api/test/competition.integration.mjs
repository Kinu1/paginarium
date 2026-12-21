import { PrismaCompetitionStore } from "../dist/modules/competition/persistence/prisma-competition.store.js";
import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { fixture } from "./fixtures/challenge-db.mjs";
import { CompetitionService } from "../dist/modules/competition/competition.service.js";
import { createLibraryService } from "../dist/app.module.js";

test("persiste a chave privada, protege revisões e repõe apenas a vaga excluída", async () => {
  const { db, owner, other, books, foreign, addBook, close } = await fixture();
  const service = new CompetitionService(
    new PrismaCompetitionStore(db),
  );
  try {
    const chosen = books.slice(0, 12).reverse();
    await assert.rejects(
      service.create(owner, "Inválida", [...chosen.slice(1), foreign.id]),
      (e) => e.kind === "not-found",
    );
    let current = await service.create(owner, "Favoritos", chosen);
    assert.deepEqual(current.slots, chosen);
    assert.equal(current.format, "manual12");
    assert.deepEqual((await service.list(owner))[0].slots, chosen);
    assert.deepEqual(await service.list(other), []);
    await assert.rejects(
      service.get(other, current.id),
      (e) => e.kind === "not-found",
    );
    const votes = await Promise.allSettled(
      [0, 1].map((i) =>
        service.choose(
          owner,
          current.id,
          current.revision,
          "A1",
          current.slots[i],
        ),
      ),
    );
    assert.equal(votes.filter((v) => v.status === "fulfilled").length, 1);
    assert.equal(
      votes.find((v) => v.status === "rejected").reason.kind,
      "conflict",
    );
    current = await service.get(owner, current.id);
    current = await service.choose(
      owner,
      current.id,
      current.revision,
      "A2",
      current.slots[2],
    );
    await createLibraryService(db).remove(owner, current.slots[0], 1);
    const vacant = await service.get(owner, current.id);
    assert.equal(vacant.slots[0], null);
    assert.deepEqual(vacant.slots.slice(1), current.slots.slice(1));
    assert.deepEqual(vacant.votes, { A2: current.slots[2] });
    await assert.rejects(
      service.choose(
        owner,
        current.id,
        vacant.revision,
        "A2",
        current.slots[3],
      ),
      (e) => e.kind === "conflict",
    );
    await assert.rejects(
      service.replace(owner, current.id, vacant.revision, 0, current.slots[2]),
      (e) => e.kind === "invalid",
    );
    const replacement = await addBook(owner, "Reposição");
    const filled = await service.replace(
      owner,
      current.id,
      vacant.revision,
      0,
      replacement.id,
    );
    assert.equal(filled.slots[0], replacement.id);
    assert.deepEqual(filled.votes, vacant.votes);
    assert.equal(
      (
        await service.choose(
          owner,
          current.id,
          filled.revision,
          "A1",
          replacement.id,
        )
      ).votes.A1,
      replacement.id,
    );
  } finally {
    await close();
  }
});

test("uma chave legada de 22 mantém posições e votos existentes e aceita a próxima decisão", async () => {
  const { db, owner, books, close } = await fixture();
  const service = new CompetitionService(new PrismaCompetitionStore(db));
  try {
    const slots = [...books].reverse();
    const votes = { P1: slots[1], P2: slots[2] };
    const row = await db.competition.create({ data: { owner, name: "Legada", slots, votes } });
    const old = await service.get(owner, row.id);
    assert.equal(old.format, "legacy22");
    assert.deepEqual(old.slots, slots);
    assert.deepEqual(old.votes, votes);
    assert.equal(old.matches.length, 21);
    const next = await service.choose(owner, old.id, old.revision, "O1", slots[1]);
    assert.deepEqual(next.votes, { ...votes, O1: slots[1] });
    assert.deepEqual(next.slots, slots);
  } finally { await close(); }
});
