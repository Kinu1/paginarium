export function isPrivateCover(url: string | null): url is string {
  return !!url && /^\/books\/[a-zA-Z0-9_-]+\/cover(?:\?v=\d+)?$/.test(url)
}
