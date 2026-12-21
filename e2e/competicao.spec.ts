import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { api, leitor } from "./helpers/leitor";
import type { Competition } from "../shared/competition";

async function abrir(page: Page) {
  await page.getByRole("button", { name: "Desafios", exact: true }).click();
  await page.getByRole("button", { name: "Competição", exact: true }).click();
}

async function entrarPelaLanding(
  page: Page,
  user: { email: string; password: string },
) {
  await page.goto("/");
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Entrar", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("E-mail", { exact: true }).fill(user.email);
  await dialog.getByLabel("Senha", { exact: true }).fill(user.password);
  await dialog.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Minha estante", exact: true }),
  ).toBeVisible();
}

async function livrosDeTeste(
  request: APIRequestContext,
  headers: Record<string, string>,
  count: number,
) {
  const result: { id: string; title: string; revision: number }[] = [];
  for (let i = 1; i <= count; i++) {
    const data = {
      title: "Obra " + String(i).padStart(2, "0"),
      author: i === 1 ? "Lúcia Andrade" : "Autoria fictícia",
    };
    // Uma capa real e local exercita o caminho de imagem privada; os demais livros usam a capa ilustrada.
    const payload =
      i === 1
        ? {
            multipart: {
              data: JSON.stringify(data),
              file: {
                name: "capa.jpg",
                mimeType: "image/jpeg",
                buffer: readFileSync(
                  join(__dirname, "../web/public/capas/atlas.jpg"),
                ),
              },
            },
          }
        : { data };
    const response = await request.post(api + "/books", {
      headers,
      ...payload,
    });
    expect(response.status()).toBe(201);
    result.push(await response.json());
  }
  return result;
}

const meses = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const pares = [
  "Janeiro × Fevereiro",
  "Março × Abril",
  "Maio × Junho",
  "Julho × Agosto",
  "Setembro × Outubro",
  "Novembro × Dezembro",
];
const blocos = ["Janeiro a Abril", "Maio a Agosto", "Setembro a Dezembro"];

function seletorVisual(page: Page, panel: Locator) {
  const mes = (nome: string) =>
    panel.getByRole("button", {
      name: "Escolher livro de " + nome,
      exact: true,
    });
  const dialogoDe = (nome: string) =>
    page.getByRole("dialog", { name: nome, exact: true });
  async function escolher(nome: string, titulo: string) {
    await mes(nome).click();
    const dialogo = dialogoDe("Escolher livro de " + nome);
    await dialogo
      .getByRole("button", { name: "Escolher " + titulo, exact: true })
      .click();
    await expect(dialogo).toHaveCount(0);
    await expect(mes(nome)).toContainText(titulo);
  }
  return { mes, dialogoDe, escolher };
}

const celebracao = (page: Page) =>
  page.getByRole("dialog", { name: "Livro campeão", exact: true });
async function fecharCelebracao(page: Page, titulo: string) {
  const popup = celebracao(page);
  await expect(
    popup.getByRole("heading", { name: titulo, exact: true }),
  ).toBeVisible();
  await popup.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(popup).toHaveCount(0);
}

for (const width of [390, 1440]) {
  test.describe("Competição em " + width + "px", () => {
    test.use({ viewport: { width, height: 900 } });

    test("mostra a capa antes do título, permite buscar e libera um livro só quando ele sai do mês", async ({
      page,
      request,
    }) => {
      const user = await leitor(request);
      const books = await livrosDeTeste(request, user.headers, 2);
      await entrarPelaLanding(page, user);
      await abrir(page);
      const panel = page.getByRole("region", { name: "Competição de livros" });
      const { mes, dialogoDe, escolher } = seletorVisual(page, panel);
      // Os livros recém-criados não têm datas: qualquer um pode representar qualquer mês.
      await mes("Janeiro").click();
      const visual = dialogoDe("Escolher livro de Janeiro");
      const busca = visual.getByRole("searchbox", {
        name: "Buscar por título ou autor",
      });
      const opcaoComCapa = visual.getByRole("button", {
        name: "Escolher " + books[0].title,
        exact: true,
      });
      const opcaoSemCapa = visual.getByRole("button", {
        name: "Escolher " + books[1].title,
        exact: true,
      });
      const imagem = opcaoComCapa.locator("img");
      await expect
        .poll(() =>
          imagem.evaluateAll(
            (nodes) =>
              nodes.length && (nodes[0] as HTMLImageElement).naturalWidth,
          ),
        )
        .toBeGreaterThan(0);
      const [capa, titulo] = await Promise.all([
        imagem.boundingBox(),
        opcaoComCapa.getByText(books[0].title, { exact: true }).boundingBox(),
      ]);
      expect(capa).toBeTruthy();
      expect(titulo).toBeTruthy();
      expect(
        capa!.y + capa!.height <= titulo!.y + 1 ||
          capa!.x + capa!.width <= titulo!.x + 1,
      ).toBeTruthy();
      await expect(opcaoSemCapa.locator(".fallback-cover")).toBeVisible();
      await busca.fill("lucia");
      await expect(opcaoComCapa).toBeVisible();
      await expect(opcaoSemCapa).toHaveCount(0);
      await busca.fill("Título inexistente na estante");
      await expect(
        visual.getByRole("button", { name: /^Escolher Obra / }),
      ).toHaveCount(0);
      await visual
        .getByRole("button", { name: "Cancelar", exact: true })
        .click();
      await expect(mes("Janeiro")).toBeFocused();
      await expect(mes("Janeiro")).not.toContainText(books[0].title);

      // Um livro indicado não aparece nos outros meses; cancelar não altera essa reserva.
      await escolher("Janeiro", books[0].title);
      const fevereiro = dialogoDe("Escolher livro de Fevereiro");
      const opcaoDeFevereiro = (livro: string) =>
        fevereiro.getByRole("button", {
          name: "Escolher " + livro,
          exact: true,
        });
      await mes("Fevereiro").click();
      await expect(opcaoDeFevereiro(books[0].title)).toHaveCount(0);
      await fevereiro
        .getByRole("searchbox", { name: "Buscar por título ou autor" })
        .fill(books[0].title);
      await expect(opcaoDeFevereiro(books[0].title)).toHaveCount(0);
      await fevereiro.press("Escape");
      await expect(mes("Janeiro")).toContainText(books[0].title);

      // Limpar o mês libera o livro. Substituir uma indicação também libera a anterior.
      await mes("Janeiro").click();
      await expect(
        visual.getByRole("button", {
          name: "Escolher " + books[0].title,
          exact: true,
        }),
      ).toBeVisible();
      await visual
        .getByRole("button", { name: "Deixar mês sem livro" })
        .click();
      await mes("Fevereiro").click();
      await expect(opcaoDeFevereiro(books[0].title)).toBeVisible();
      await fevereiro.getByRole("button", { name: "Cancelar" }).click();
      await escolher("Janeiro", books[0].title);
      await escolher("Janeiro", books[1].title);
      await mes("Fevereiro").click();
      await expect(opcaoDeFevereiro(books[0].title)).toBeVisible();
      await expect(opcaoDeFevereiro(books[1].title)).toHaveCount(0);
      await fevereiro.press("Escape");
    });

    test("orienta os votos pendentes e libera cada duelo assim que os seus candidatos são conhecidos", async ({
      page,
      request,
    }) => {
      const user = await leitor(request);
      const livros = await livrosDeTeste(request, user.headers, 12);
      const criada = await request.post(api + "/competitions", {
        headers: user.headers,
        data: { name: "Decisões por etapa", bookIds: livros.map((l) => l.id) },
      });
      expect(criada.status()).toBe(201);
      await entrarPelaLanding(page, user);
      await abrir(page);
      const painel = page.getByRole("region", { name: "Competição de livros" });
      const primeira = (i: number) =>
        painel.getByRole("group", {
          name: "Primeira rodada, " + pares[i],
          exact: true,
        });
      const segunda = (i: number) =>
        painel.getByRole("group", {
          name: "Segunda rodada, " + blocos[i],
          exact: true,
        });
      const final = painel.getByRole("group", {
        name: "Final entre três",
        exact: true,
      });
      const opcao = (grupo: Locator, i: number) =>
        grupo.getByRole("button", { name: livros[i].title, exact: true });
      async function votar(grupo: Locator, i: number) {
        const escolha = opcao(grupo, i);
        await expect(escolha).toBeEnabled();
        await escolha.click();
        await expect(escolha).toHaveAttribute("aria-pressed", "true");
      }
      const proximo = painel.getByRole("button", {
        name: "Ir para o próximo duelo",
        exact: true,
      });
      await proximo.click();
      await expect(opcao(primeira(0), 0)).toBeFocused();
      await expect(opcao(primeira(0), 0)).toContainText("Escolher vencedor");
      await votar(primeira(0), 0);
      await expect(opcao(primeira(0), 0)).toContainText("Vencedor");
      await expect(opcao(segunda(0), 0)).toBeDisabled();
      await expect(segunda(0)).toContainText("Aguardando: Março × Abril.");
      await proximo.click();
      await expect(opcao(primeira(1), 2)).toBeFocused();
      await votar(primeira(1), 2);
      await expect(segunda(0)).toContainText("Escolha o vencedor deste duelo");
      await proximo.click();
      await expect(opcao(segunda(0), 0)).toBeFocused();
      await expect(opcao(segunda(0), 0)).toContainText("Escolher vencedor");
      await votar(segunda(0), 0);
      const estado = await request.get(api + "/competitions", {
        headers: user.headers,
      });
      expect(estado.ok()).toBeTruthy();
      const [parcial] = (await estado.json()) as Competition[];
      expect(parcial.votes).toEqual({
        A1: livros[0].id,
        A2: livros[2].id,
        B1: livros[0].id,
      });
      await expect(opcao(final, 0)).toBeDisabled();
      await expect(final).toContainText(/1 de 3 definidos/i);
      await votar(primeira(2), 4);
      await votar(primeira(3), 6);
      await votar(segunda(1), 4);
      await expect(opcao(final, 0)).toBeDisabled();
      await expect(opcao(final, 4)).toBeDisabled();
      await expect(final).toContainText(/2 de 3 definidos/i);
      await expect(final).toContainText(/Setembro a Dezembro/);
      await votar(primeira(4), 8);
      await votar(primeira(5), 10);
      await votar(segunda(2), 8);
      await proximo.click();
      await expect(opcao(final, 0)).toBeFocused();
      await expect(opcao(final, 8)).toContainText("Escolher campeão");
      await opcao(final, 8).click();
      await fecharCelebracao(page, livros[8].title);
      await expect(
        painel.getByRole("status").filter({ hasText: /campeão/i }),
      ).toContainText(livros[8].title);
    });

    test("celebra um campeão confirmado com a capa, mas não celebra erro, repetição ou recarga", async ({
      page,
      request,
    }) => {
      const reduzir = width === 390;
      await page.emulateMedia({
        reducedMotion: reduzir ? "reduce" : "no-preference",
      });
      const user = await leitor(request);
      const books = await livrosDeTeste(request, user.headers, 12);
      const inicio = await request.post(api + "/competitions", {
        headers: user.headers,
        data: {
          name: "Final de teste",
          bookIds: books.map((b) => b.id),
        },
      });
      expect(inicio.status()).toBe(201);
      let torneio: Competition = await inicio.json();
      const path = "/api/competitions/" + torneio.id + "/votes";
      const endpoint = api + "/competitions/" + torneio.id + "/votes";
      for (const [matchId, i] of [
        ["A1", 0],
        ["A2", 2],
        ["A3", 4],
        ["A4", 6],
        ["A5", 8],
        ["A6", 10],
        ["B1", 0],
        ["B2", 4],
        ["B3", 8],
      ] as const) {
        const voto = await request.put(endpoint, {
          headers: user.headers,
          data: {
            revision: torneio.revision,
            matchId,
            winnerId: books[i].id,
          },
        });
        expect(voto.ok()).toBeTruthy();
        torneio = await voto.json();
      }
      await entrarPelaLanding(page, user);
      await abrir(page);
      const final = page.getByRole("group", {
        name: "Final entre três",
        exact: true,
      });
      const candidato = (i: number) =>
        final.getByRole("button", { name: books[i].title, exact: true });
      const popup = celebracao(page);
      await expect(popup).toHaveCount(0);
      const chamadas: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "PUT" && new URL(r.url()).pathname === path)
          chamadas.push(path);
      });
      await page.route(
        "**" + path,
        (r) =>
          r.fulfill({
            status: 503,
            json: { message: "Falha temporária de teste." },
          }),
        { times: 1 },
      );
      await candidato(0).click();
      await expect(page.getByRole("alert")).toContainText("Falha temporária");
      await expect(popup).toHaveCount(0);
      await expect(candidato(0)).toHaveAttribute("aria-pressed", "false");

      await candidato(0).click();
      await expect(popup).toBeVisible();
      await expect(
        popup.getByRole("heading", { name: books[0].title, exact: true }),
      ).toBeVisible();
      await expect
        .poll(() =>
          popup
            .locator("img")
            .evaluateAll((imgs) =>
              imgs.some((img) => (img as HTMLImageElement).naturalWidth > 0),
            ),
        )
        .toBe(true);
      if (reduzir) {
        expect(
          await popup.evaluate(
            (el) => el.getAnimations({ subtree: true }).length,
          ),
        ).toBe(0);
      } else {
        await expect
          .poll(() =>
            popup.evaluate((el) => el.getAnimations({ subtree: true }).length),
          )
          .toBeGreaterThan(0);
      }
      await popup.getByRole("button", { name: "Fechar", exact: true }).click();
      await expect(popup).toHaveCount(0);
      await expect(candidato(0)).toHaveAttribute("aria-pressed", "true");
      await page.reload();
      await abrir(page);
      await expect(candidato(0)).toHaveAttribute("aria-pressed", "true");
      await expect(popup).toHaveCount(0);
      const antes = chamadas.length;
      await candidato(0).click();
      await expect(popup).toHaveCount(0);
      expect(chamadas).toHaveLength(antes);
      await candidato(4).click();
      await expect(
        popup.getByRole("heading", { name: books[4].title, exact: true }),
      ).toBeVisible();
      await expect(popup.locator(".fallback-cover")).toBeVisible();
      await popup.press("Escape");
      await expect(popup).toHaveCount(0);
      await expect(candidato(4)).toHaveAttribute("aria-pressed", "true");
      expect(chamadas).toHaveLength(antes + 1);
    });

    test("associa livros aos 12 meses e escolhe o campeão entre três sem sorteio ou avanço automático", async ({
      page,
      request,
    }) => {
      const user = await leitor(request);
      const books = await livrosDeTeste(request, user.headers, 13);
      const reserva = books[12];
      const seeds = books.slice(0, 12).reverse();
      const fetchTournament = async () => {
        const result = await request.get(api + "/competitions", {
          headers: user.headers,
        });
        expect(result.ok()).toBeTruthy();
        return ((await result.json()) as Competition[])[0];
      };
      await entrarPelaLanding(page, user);
      await abrir(page);
      const panel = page.getByRole("region", { name: "Competição de livros" });
      await panel.getByLabel("Nome da competição").fill("Minha chave");
      const { dialogoDe, escolher } = seletorVisual(page, panel);
      const first = (n: number) =>
        panel.getByRole("group", {
          name: "Primeira rodada, " + pares[n - 1],
          exact: true,
        });
      const second = (n: number) =>
        panel.getByRole("group", {
          name: "Segunda rodada, " + blocos[n - 1],
          exact: true,
        });
      const start = panel.getByRole("button", { name: "Iniciar competição" });
      await expect(start).toBeDisabled();
      for (let i = 0; i < meses.length; i++) {
        const entrada = first(Math.floor(i / 2) + 1)
          .getByRole("button")
          .nth(i % 2);
        await expect(entrada).toHaveAccessibleName(
          "Escolher livro de " + meses[i],
        );
        await escolher(meses[i], seeds[i].title);
      }
      await expect(start).toBeEnabled();
      await start.click();
      await expect(
        panel.getByRole("heading", { name: "Minha chave" }),
      ).toBeVisible();
      const final = panel.getByRole("group", {
        name: "Final entre três",
        exact: true,
      });
      const winner = panel.getByRole("status").filter({ hasText: /campeão/i });
      const started = await fetchTournament();
      expect(started.format).toBe("manual12");
      expect(started.slots).toEqual(seeds.map((b) => b.id));
      expect(started.votes).toEqual({});
      await expect(
        panel.getByRole("group", { name: /^Primeira rodada, / }),
      ).toHaveCount(6);
      await expect(
        panel.getByRole("group", { name: /^Segunda rodada, / }),
      ).toHaveCount(3);
      for (let i = 0; i < 6; i++) {
        const pair = first(i + 1);
        await expect(pair.getByRole("button")).toHaveCount(2);
        await expect(pair.getByRole("button").first()).toHaveAccessibleName(
          seeds[i * 2].title,
        );
        await expect(pair.getByRole("button").last()).toHaveAccessibleName(
          seeds[i * 2 + 1].title,
        );
        await expect(
          pair.getByRole("button").first(),
        ).toHaveAccessibleDescription(new RegExp(meses[i * 2]));
        await expect(
          pair.getByRole("button").last(),
        ).toHaveAccessibleDescription(new RegExp(meses[i * 2 + 1]));
        const pick = pair.getByRole("button", {
          name: seeds[i * 2].title,
          exact: true,
        });
        await pick.click();
        await expect(pick).toHaveAttribute("aria-pressed", "true");
      }
      expect(Object.keys((await fetchTournament()).votes)).toHaveLength(6);
      for (let i = 0; i < 3; i++) {
        const pair = second(i + 1);
        await expect(pair.getByRole("button")).toHaveCount(2);
        await expect(
          pair.getByRole("button").first(),
        ).toHaveAccessibleDescription(new RegExp(pares[i * 2]));
        await expect(
          pair.getByRole("button").last(),
        ).toHaveAccessibleDescription(new RegExp(pares[i * 2 + 1]));
        const pick = pair.getByRole("button", {
          name: seeds[i * 4].title,
          exact: true,
        });
        await expect(pick).toHaveAttribute("aria-pressed", "false");
        await pick.click();
        await expect(pick).toHaveAttribute("aria-pressed", "true");
      }
      await expect(final.getByRole("button")).toHaveCount(3);
      for (let i = 0; i < blocos.length; i++)
        await expect(
          final.getByRole("button").nth(i),
        ).toHaveAccessibleDescription(new RegExp(blocos[i]));

      await expect(winner).toHaveCount(0);
      expect(Object.keys((await fetchTournament()).votes)).toHaveLength(9);
      await final
        .getByRole("button", { name: seeds[8].title, exact: true })
        .click();
      await fecharCelebracao(page, seeds[8].title);
      await expect(winner).toContainText(seeds[8].title);
      await page.reload();
      await abrir(page);
      await expect(winner).toContainText(seeds[8].title);
      await expect(celebracao(page)).toHaveCount(0);
      // Depois de recarregar, os mesmos livros continuam nos seus pares de meses.
      for (let i = 0; i < pares.length; i++) {
        await expect(
          first(i + 1)
            .getByRole("button")
            .first(),
        ).toHaveAccessibleName(seeds[i * 2].title);
        await expect(
          first(i + 1)
            .getByRole("button")
            .last(),
        ).toHaveAccessibleName(seeds[i * 2 + 1].title);
      }
      const won = await fetchTournament();
      expect(won.votes.F1).toBe(seeds[8].id);
      expect(Object.keys(won.votes)).toHaveLength(10);

      await first(1)
        .getByRole("button", { name: seeds[1].title, exact: true })
        .click();
      const confirm = page.getByRole("dialog");
      await confirm.getByRole("button", { name: "Manter resultado" }).click();
      await expect(winner).toContainText(seeds[8].title);
      expect((await fetchTournament()).votes).toEqual(won.votes);
      await first(1)
        .getByRole("button", { name: seeds[1].title, exact: true })
        .click();
      await confirm.getByRole("button", { name: "Alterar vencedor" }).click();
      await expect(winner).toHaveCount(0);
      const changed = await fetchTournament();
      const { B1: oldB1, F1: oldF1, ...otherVotes } = won.votes;
      expect(changed.votes).toEqual({ ...otherVotes, A1: seeds[1].id });
      const removed = seeds[0];
      expect(
        (
          await request.delete(
            api + "/books/" + removed.id + "?revision=" + removed.revision,
            {
              headers: user.headers,
            },
          )
        ).status(),
      ).toBe(204);
      await page.reload();
      await abrir(page);
      const repor = panel.getByRole("button", {
        name: "Repor livro de Janeiro",
        exact: true,
      });
      const reposicao = dialogoDe("Repor livro de Janeiro");
      await repor.click();
      await expect(
        reposicao.getByRole("button", {
          name: "Escolher " + seeds[1].title,
          exact: true,
        }),
      ).toHaveCount(0);
      await reposicao
        .getByRole("searchbox", { name: "Buscar por título ou autor" })
        .fill(reserva.title);
      const candidato = reposicao.getByRole("button", {
        name: "Escolher " + reserva.title,
        exact: true,
      });
      await expect(candidato.locator(".fallback-cover")).toBeVisible();
      await reposicao.getByRole("button", { name: "Cancelar" }).click();
      await expect(repor).toBeFocused();
      expect((await fetchTournament()).slots[0]).toBeNull();
      await repor.click();
      await candidato.click();
      await expect(reposicao).toHaveCount(0);
      await expect(
        first(1).getByRole("button", { name: reserva.title, exact: true }),
      ).toBeVisible();
      const replaced = await fetchTournament();
      expect(replaced.slots).toEqual([
        reserva.id,
        ...seeds.slice(1).map((b) => b.id),
      ]);
      expect(replaced.votes.B2).toBe(won.votes.B2);
      expect(replaced.votes.B3).toBe(won.votes.B3);
      await page.reload();
      await abrir(page);
      await expect(
        first(1).getByRole("button", { name: reserva.title, exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    });
  });
}

test("abre uma chave histórica de 22 livros com os votos existentes, sem convertê-la", async ({
  page,
  request,
}) => {
  const user = await leitor(request);
  const books = await livrosDeTeste(request, user.headers, 22);
  const slots = books.map((b) => b.id);
  const matches: Competition["matches"] = [];
  const votes: Record<string, string> = {};
  function rodada(
    round: Competition["matches"][number]["round"],
    prefix: string,
    refs: string[],
  ) {
    const winners: string[] = [];
    for (let i = 0; i < refs.length; i += 2) {
      const id = prefix + (i / 2 + 1);
      const winner = refs[i];
      matches.push({
        id,
        round,
        left: winner,
        right: refs[i + 1],
        third: null,
        winner,
      });
      votes[id] = winner;
      winners.push(winner);
    }
    return winners;
  }
  const p = rodada("preliminary", "P", slots.slice(0, 12));
  const oitavas = [
    ...p.flatMap((id, i) => [slots[12 + i], id]),
    ...slots.slice(18),
  ];
  const o = rodada("last16", "O", oitavas);
  const q = rodada("quarter", "Q", o);
  const semi = rodada("semi", "S", q);
  const [winnerId] = rodada("final", "F", semi);
  const legacy: Competition = {
    id: "legado-de-teste",
    challengeId: null,
    format: "legacy22",
    revision: 22,
    name: "Chave histórica",
    createdAt: "2025-12-20T12:00:00.000Z",
    slots,
    matches,
    votes,
  };
  const mutations: string[] = [];
  await page.route("**/api/competitions**", (route) => {
    if (route.request().method() !== "GET") {
      mutations.push(route.request().method());
      return route.abort();
    }
    return route.fulfill({ json: [legacy] });
  });
  await entrarPelaLanding(page, user);
  await abrir(page);
  const panel = page.getByRole("region", { name: "Competição de livros" });
  await expect(
    panel.getByRole("heading", { name: "Chave histórica" }),
  ).toBeVisible();
  await expect(panel.getByRole("group", { name: /^[POQSF]\d+$/ })).toHaveCount(
    21,
  );
  const final = panel.getByRole("group", { name: "F1", exact: true });
  await expect(final.getByRole("button")).toHaveCount(2);
  const champion = books.find((b) => b.id === winnerId)!;
  await expect(
    final.getByRole("button", { name: champion.title, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    panel.getByRole("status").filter({ hasText: /campeão/i }),
  ).toContainText(champion.title);
  await expect(celebracao(page)).toHaveCount(0);
  expect(mutations).toEqual([]);
});
