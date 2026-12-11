export function isAprilFoolsPath(pathname: string): boolean {
  return !/^\/[^/]+\/(?:admin|builds|developer-portal|donate|login|my-flathub|payment|purchase|settings|wallet|apps\/(?:manage|new|(?:[^/]+\/)?purchase))(?:\/|$)/.test(
    pathname,
  )
}

export function applyAprilFools(pathname: string) {
  document.documentElement.classList.toggle("vf", isAprilFoolsPath(pathname))
}
