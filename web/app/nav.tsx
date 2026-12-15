import Link from 'next/link'

export function Nav() {
  return (
    <nav className="sticky top-0 z-20 bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 lg:px-8">
        <Link href="/" className="text-[19px] font-semibold tracking-[-0.04em]">beluga</Link>
        <div className="flex items-center gap-2">
          <Link href="/demo" className="hidden rounded-xl px-3 py-2 text-sm text-muted transition hover:text-ink sm:block">Demo</Link>
          <Link href="/research" className="rounded-xl px-2 py-2 text-sm text-muted transition hover:text-ink sm:px-3"><span className="sm:hidden">Research</span><span className="hidden sm:inline">AI Research</span></Link>
          <a href="https://github.com/ayuxy027/beluga" className="btn" aria-label="Source on GitHub">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor"><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.67.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0z" /></svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
          <Link href="/demo" className="btn-primary">Open the demo</Link>
        </div>
      </div>
    </nav>
  )
}
