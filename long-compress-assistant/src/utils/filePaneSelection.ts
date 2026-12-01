export function extendFileSelection(
  entries: readonly { path: string }[],
  selected: ReadonlySet<string>,
  anchor: string,
  path: string,
  event: Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>,
  selectionMode: boolean,
) {
  const additive = event.ctrlKey || event.metaKey || selectionMode
  const next = new Set(additive ? selected : [])
  if (event.shiftKey && anchor) {
    const from = entries.findIndex(entry => entry.path === anchor)
    const to = entries.findIndex(entry => entry.path === path)
    if (from >= 0 && to >= 0) {
      for (let index = Math.min(from, to); index <= Math.max(from, to); index++) {
        next.add(entries[index].path)
      }
      return { paths: next, anchor }
    }
  }
  if (additive && next.has(path)) next.delete(path)
  else next.add(path)
  return { paths: next, anchor: path }
}
