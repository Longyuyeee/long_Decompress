// Show the shortest distinct suffix for duplicate names, always including the parent.
// Keep the original path for tooltips, actions and files with unique names.
export function distinctPaths(paths: string[]): Map<string, string> {
  const groups = new Map<string, string[]>()
  const result = new Map<string, string>()
  for (const path of new Set(paths)) {
    const key = path.split(/[\\/]/).pop()!.toLowerCase()
    const group = groups.get(key)
    if (group) group.push(path)
    else groups.set(key, [path])
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const rows = group.map(path => ({ path, parts: path.split(/[\\/]/).reverse() }))
    rows.sort((a, b) => a.parts.join('/').toLowerCase().localeCompare(b.parts.join('/').toLowerCase()))
    rows.forEach(({ path, parts }, index) => {
      let length = 2
      for (const neighbor of [rows[index - 1], rows[index + 1]]) {
        if (!neighbor) continue
        let i = 1
        while (i < parts.length && parts[i].toLowerCase() === neighbor.parts[i]?.toLowerCase()) i++
        length = Math.max(length, i + 1)
      }
      result.set(path, parts.slice(0, length).reverse().join(' / '))
    })
  }
  return result
}
