import { buildDraftFiles } from './arquivos.mjs'

const confirm = document.getElementById('autorizar')
const download = document.getElementById('baixar')
const status = document.getElementById('status')
const origin = new URL(document.getElementById('novo-site').href).origin

let files = []
let next = 0
function receiveOwner(event) {
  if (event.origin !== origin || event.source !== window.opener ||
      event.data?.type !== 'paginarium:export-owner' || typeof event.data.owner !== 'string' ||
      !event.data.owner || event.data.owner.length > 128) return
  window.removeEventListener('message', receiveOwner)
  confirm.hidden = true
  try {
    files = buildDraftFiles(localStorage, event.data.owner)
    status.textContent = files.length
      ? 'Guardamos os rascunhos desta conta em ' + files.length + ' arquivo(s).'
      : 'Nenhuma resenha por exportar nesta conta e neste navegador.'
    download.hidden = !files.length
  } catch {
    status.textContent = 'O navegador não disponibilizou os rascunhos.'
  }
}

if (window.opener) {
  confirm.hidden = false
  window.addEventListener('message', receiveOwner)
  confirm.addEventListener('click', () => {
    status.textContent = 'Aguardando a conta aberta no novo Paginarium…'
    window.opener.postMessage({ type: 'paginarium:export-request' }, origin)
  })
}

download.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(files[next])], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'paginarium-rascunhos-' + (next + 1) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
  next += 1
  download.hidden = next === files.length
  status.textContent = download.hidden
    ? 'Arquivos gerados. Importe cada um na sua conta no novo Paginarium.'
    : 'Arquivo gerado. Baixe também a próxima parte.'
})
