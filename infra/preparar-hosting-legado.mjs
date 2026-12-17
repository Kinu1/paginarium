import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [, , phase, newUrl, previousBuild] = process.argv
const repo = fileURLToPath(new URL('../', import.meta.url))
const origin = new URL(newUrl)
if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
  throw new Error('Informe somente a origem HTTPS do novo Paginarium.')
}
if (phase !== 'transicao' && phase !== 'redirecionamento') {
  throw new Error('Use transicao (com o caminho do build antigo) ou redirecionamento.')
}
const prior = previousBuild && resolve(previousBuild)
if (phase === 'transicao' && (!prior || !existsSync(join(prior, 'index.html')))) {
  throw new Error('Informe o build estático da versão antiga, que contém index.html.')
}

const temp = join(repo, '.qa')
mkdirSync(temp, { recursive: true })
const output = mkdtempSync(join(temp, 'hosting-legado-'))
const site = join(output, 'public')
if (phase === 'transicao') cpSync(prior, site, { recursive: true })
const exporter = join(site, 'recuperar-rascunhos')
cpSync(join(repo, 'infra', 'legado', 'recuperar-rascunhos'), exporter, { recursive: true })
const html = join(exporter, 'index.html')
writeFileSync(html, readFileSync(html, 'utf8').replace('__PAGINARIUM_NEW_ORIGIN__', origin.origin))

const original = JSON.parse(readFileSync(join(repo, 'firebase.json'), 'utf8')).hosting
// O build anterior tem uma única entrada HTML, inclusive para as ações de conta.
const hosting = { ...original, public: 'public', rewrites: [{ source: '**', destination: '/index.html' }] }
hosting.headers.push({
  source: '/recuperar-rascunhos{,/**}',
  headers: [
    { key: 'Cache-Control', value: 'no-store' },
    { key: 'Cross-Origin-Opener-Policy', value: 'unsafe-none' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
  ],
})
if (phase === 'redirecionamento') {
  hosting.redirects = ['/', '/index.html'].map(source => ({ source, destination: origin.origin, type: 302 }))
  hosting.rewrites = [{ source: '**', destination: '/404.html' }]
  writeFileSync(join(site, '404.html'), '<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
    '<title>Paginarium</title><p><a href="' + origin.origin + '">Abrir o novo Paginarium</a></p>' +
    '<p><a href="/recuperar-rascunhos/">Recuperar rascunhos</a></p>')
}
const config = join(output, 'firebase.json')
writeFileSync(config, JSON.stringify({ hosting }, null, 2) + '\n')
console.log(config)
