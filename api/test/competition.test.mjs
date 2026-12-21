import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { participants } from "../dist/modules/competition/participants.schema.js";
import { CompetitionService } from "../dist/modules/competition/competition.service.js";
import {
  orderedSlots,
  formatOf,
  invalidate,
  matches,
  pairs,
  vote,
} from "../dist/modules/competition/domain/bracket.js";

const books = Array.from({ length: 22 }, (_, i) => "livro-" + i);

test("a votação repetida preserva a revisão; a reposição verifica o novo livro antes da alteração", async () => {
  const slots = [...books];
  const stored = { slots, votes: { P1: books[0] } };
  const calls = [];
  const store = {
    async change(owner, id, revision, requiredBooks, apply) {
      calls.push({ owner, id, revision, requiredBooks });
      return apply(stored);
    },
  };
  const competition = new CompetitionService(store);
  assert.equal(
    await competition.choose("pessoa", "chave", 3, "P1", books[0]),
    null,
  );
  slots[0] = null;
  const patch = await competition.replace("pessoa", "chave", 3, 0, "novo");
  assert.equal(patch.slots[0], "novo");
  assert.equal(stored.slots[0], null);
  assert.deepEqual(
    calls.map((c) => c.requiredBooks),
    [[], ["novo"]],
  );
});

test("normaliza os participantes e rejeita o mesmo livro com grafias distintas", () => {
  const ids = Array.from({ length: 12 }, () => randomUUID());
  const uppercase = ids.map((id) => id.toUpperCase());
  assert.deepEqual(participants.parse(uppercase), ids);
  assert.equal(
    participants.safeParse([ids[1], ...uppercase.slice(1)]).success,
    false,
  );
});

test("22 obras disputam seis preliminares antes das oitavas e precisam de 21 votos", () => {
  const slots = [...books];
  assert.equal(formatOf(slots), "legacy22");
  assert.equal(pairs.filter((p) => p.round === "preliminary").length, 6);
  const leaves = pairs
    .flatMap((p) => [p.left, p.right])
    .filter((v) => typeof v === "number");
  assert.equal(new Set(leaves).size, 22);
  assert.equal(leaves.length, 22);
  let votes = {};
  for (const pair of pairs) {
    const match = matches(slots, votes).find((m) => m.id === pair.id);
    assert.ok(match.left && match.right);
    votes = vote(slots, votes, match.id, match.left);
  }
  assert.equal(Object.keys(votes).length, 21);
  assert.ok(matches(slots, votes).at(-1).winner);
  const changed = vote(slots, votes, "P1", slots[1]);
  for (const child of ["O1", "Q1", "S1", "F1"])
    assert.equal(changed[child], undefined);
  for (const other of ["P2", "O2", "Q2", "S2"])
    assert.equal(changed[other], votes[other]);
  const vacancy = [...slots];
  vacancy[0] = null;
  const afterDelete = invalidate(slots, 0, votes);
  assert.equal(afterDelete.P1, undefined);
  assert.equal(afterDelete.O2, votes.O2);
  assert.throws(() => vote(vacancy, afterDelete, "P2", slots[2]));
});

test("as 12 posições escolhidas geram seis duelos, três duelos e uma final com três livros", () => {
  const ids = books.slice(0, 12).reverse();
  const slots = orderedSlots(ids);
  assert.equal(formatOf(slots), "manual12");
  assert.deepEqual(slots, ids);
  assert.notEqual(slots, ids);
  for (const invalid of [books, slots.slice(1), [...slots.slice(1),slots[1]]])
    assert.throws(() => orderedSlots(invalid));
  let votes = {};
  const schedule = matches(slots, votes);
  assert.deepEqual(schedule.map(m => m.id), ["A1","A2","A3","A4","A5","A6","B1","B2","B3","F1"]);
  assert.deepEqual(schedule.slice(0,6).map(m => [m.left,m.right]).flat(), ids);
  assert.ok(schedule.every(m => m.winner === null));
  assert.throws(() => vote(slots, votes, "B1", slots[0]));
  assert.throws(() => vote(slots, votes, "A1", slots[2]));
  for (const m of schedule.slice(0,6)) votes = vote(slots, votes, m.id, m.right);
  for (const m of matches(slots,votes).slice(6,8)) votes = vote(slots, votes, m.id, m.left);
  assert.throws(() => vote(slots, votes, "F1", slots[1]));
  votes = vote(slots, votes, "B3", slots[11]);
  const final = matches(slots,votes).at(-1);
  assert.deepEqual([final.left,final.right,final.third,final.winner], [slots[1],slots[5],slots[11],null]);
  votes = vote(slots, votes, "F1", final.third);
  assert.equal(matches(slots, votes).at(-1).winner, slots[11]);
  assert.equal(vote(slots, votes, "F1", final.third), votes);
  const revised = vote(slots, votes, "A6", slots[10]);
  assert.equal(revised.B3, undefined);
  assert.equal(revised.F1, undefined);
  assert.deepEqual([revised.B1,revised.B2], [votes.B1,votes.B2]);
  const removed = invalidate(slots, 11, votes);
  assert.equal(removed.A6, undefined);
  assert.equal(removed.B3, undefined);
  assert.equal(removed.F1, undefined);
  assert.equal(removed.A5, votes.A5);
  assert.equal(removed.B1, votes.B1);
});
