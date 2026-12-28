// Supplied synchronously by the portable Windows host. Never persist an
// edition flag in settings shared between machines or builds.
declare global {
  interface Window { __LONG_PORTABLE_DATA__?: string }
}

export const portableDataDir = typeof window === 'undefined' ? '' : window.__LONG_PORTABLE_DATA__ ?? ''
export const isPortable = Boolean(portableDataDir)
