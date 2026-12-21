import type { Book, YearState } from '@contracts/contracts';

export const months = Array.from({ length: 12 }, (_, m) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2020, m, 1)));
// As posições do bingo e as chaves de cor são identificadores já salvos no diário.
export function bingoSquares(year?: number, overrides: YearState['squareLabels'] = {}): string[] {
  const defaults = [
    'Um livro de um(a) autor(a) brasileiro(a)', '500+ páginas', 'Um livro publicado esse ano', 'Um livro com L no nome', 'Ler um novo autor',
    year === undefined ? 'Um livro hypado do ano' : `Um livro hypado de ${year}`, 'Me emocionar lendo um livro', 'Um livro que passa em um país diferente', 'Um livro único', 'Completar um desafio do ano',
    'Leitura de 5 luas', 'BookTok me fez ler', 'Casa livre', 'Um livro com capa rosa', 'Ler um livro de romance',
    'Se apaixonar pelo personagem', 'Madrugar lendo', 'Ler mais de 3 livros no mês', 'Terminar uma saga', 'Ler mais de 2 livros no mês',
    'Ler ouvindo música', 'Ler 1 livro físico', 'Ler em um transporte público', 'Comprar um livro', 'Ler um livro pela capa',
  ];
  return defaults.map((text, i) => i === 12 ? text : overrides[i] ?? text);
}
// Modelos pessoais não pertencem a um ano específico.
export const squares = bingoSquares();

const rainbow = [
  ['Amarelo', 'Amarelo', '#c49b37'], ['Laranja', 'Laranja', '#cb723f'],
  ['Vermelho', 'Vermelho', '#ab4b51'], ['Verde', 'Verde', '#54795d'],
  ['Azul', 'Azul claro', '#79adce'], ['Anil', 'Azul escuro', '#334c74'],
  ['Violeta', 'Roxo', '#80628e'],
] as const;
export const colors: Record<string, string> = Object.fromEntries(rainbow.map(([key, , hex]) => [key, hex]));
const colorLabels: ReadonlyMap<string, string> = new Map(rainbow.map(([key, label]) => [key, label]));
export const colorLabel = (key: string) => colorLabels.get(key) ?? key;
export const letters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
const annualGoals = {
  squares: squares.flatMap((_, i) => i === 12 ? [] : [String(i)]),
  letters,
  colors: Object.keys(colors),
};
export function annualProgress(state: YearState) {
  function count(group: keyof typeof annualGoals) {
    const goals = annualGoals[group];
    return { done: goals.filter(key => Boolean(state[group][key])).length, total: goals.length };
  }
  return { squares: count('squares'), letters: count('letters'), colors: count('colors') };
}
export const inMonth = (book:Book, year:number, month:number) =>
  book.readings.some(r => r.finished?.slice(0,7) === year + '-' + String(month).padStart(2,'0'));

export function bracket(monthly: string[], rounds: YearState['rounds']) {
  // Quatro vagas livres distribuem os doze meses entre as duas metades da chave.
  let current = [monthly[0], '', monthly[1], monthly[2], monthly[3], '', monthly[4], monthly[5],
    monthly[6], '', monthly[7], monthly[8], monthly[9], '', monthly[10], monthly[11]]
    .map(id => ({ id: id || '', pending: false }));
  const stages: {key:string; pair:string[]; winner:string; pending:boolean}[][] = [];
  while (current.length > 1) {
    const next = [];
    const matches = [];
    for (let n = 0; n < current.length; n += 2) {
      const a = current[n], b = current[n + 1];
      const pair = [...new Set([a.id,b.id].filter(Boolean))];
      const pending = a.pending || b.pending;
      const key = 'r' + stages.length + '-' + n / 2;
      const winner = pending ? '' : pair.length === 1 ? pair[0] : pair.includes(rounds[key]) ? rounds[key] : '';
      matches.push({key,pair,winner,pending});
      next.push({id:winner, pending:pending || (pair.length > 1 && !winner)});
    }
    stages.push(matches);
    current = next;
  }
  return { stages, winner:current[0].id };
}
