export type PublicAccountMode = 'entrar' | 'criar'

export function accountEntry(url: URL): PublicAccountMode | null {
  if (url.searchParams.get('auth') === 'google-error') return 'entrar'
  const mode = url.searchParams.get('conta')
  return mode === 'entrar' || mode === 'criar' ? mode : null
}

export function publicAccountUrl(mode: PublicAccountMode, url = new URL(location.href)) {
  url.pathname = '/'
  url.searchParams.delete('modo')
  url.searchParams.delete('auth')
  url.searchParams.set('conta', mode)
  return url.pathname + url.search + url.hash
}

// For a legacy collection link with an account prompt, keep the collection after login.
export function withoutAccountQuery(pathname: string, url = new URL(location.href)) {
  url.pathname = pathname
  // An account prompt takes precedence if an old link also requested a demo.
  url.searchParams.delete('modo')
  url.searchParams.delete('auth')
  url.searchParams.delete('conta')
  return url.pathname + url.search + url.hash
}
