import type { PasswordEntry } from '@/stores/password'

// The reserved tag travels with the entry in existing backups and task editors.
const prefix = 'long:scope:v1:'
export function visibleTags(tags: string[] = []) {
  return tags.filter(tag => !tag.startsWith(prefix))
}
export function emptyScope() {
  return { folder: '', name: '', batch: false, workflow: '' }
}
type Scope = ReturnType<typeof emptyScope>
export function entryScope(tags: string[]): Scope {
  const tag = tags.find(value => value.startsWith(prefix))
  if (tag) {
    try {
      const data = JSON.parse(tag.slice(prefix.length))
      if (typeof data?.folder === 'string' && typeof data.name === 'string' &&
          typeof data.workflow === 'string' && typeof data.batch === 'boolean') return data
    } catch { /* Older or unrecognized tags do not suggest a password. */ }
  }
  return emptyScope()
}
export function applyScope(tags: string[], scope: Scope) {
  const kept = visibleTags(tags)
  const clean = { folder: scope.folder.trim(), name: scope.name.trim(), batch: scope.batch, workflow: scope.workflow.trim() }
  if (Object.values(clean).some(Boolean)) kept.push(prefix + JSON.stringify(clean))
  return kept
}

export function scopeMatches(entry: Pick<PasswordEntry, 'tags'>, paths: string[], batch: boolean, workflow = '') {
  const rules = entryScope(entry.tags || [])
  if (!Object.values(rules).some(Boolean) || (rules.batch && !batch)) return false
  if (rules.workflow && rules.workflow.toLowerCase() !== workflow.toLowerCase()) return false
  if (!rules.name && !rules.folder) return true
  const folder = rules.folder.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase()
  return paths.length > 0 && paths.every(path => {
    const normalized = path.replaceAll('\\', '/').toLowerCase()
    const file = normalized.slice(normalized.lastIndexOf('/') + 1)
    return (!rules.folder || normalized.startsWith(folder + '/')) && file.includes(rules.name.toLowerCase())
  })
}

export function scopeSummary(tags: string[] = [], language = 'zh-CN') {
  const scope = entryScope(tags)
  const en = language === 'en-US'
  return [
    scope.folder,
    scope.name && (en ? 'Name contains ' : '文件名含 ') + scope.name,
    scope.workflow && (en ? 'Workflow ' : '工作流 ') + scope.workflow,
    scope.batch && (en ? 'Multiple files only' : '仅多选'),
  ].filter(Boolean).join(' · ')
}
