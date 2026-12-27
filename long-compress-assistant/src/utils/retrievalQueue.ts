import { pathKey } from './resultLocation'

export type RetrievalPolicy = { keepStructure: boolean; conflictPolicy: 'rename' | 'skip' }
export type PolicyChange = { taskId: string; key: string; description: string }

export function sameDestination(first: string, second: string) {
  return pathKey(first) === pathKey(second)
}

export function sameFiles(a: string[] | undefined, b: string[]) {
  return a?.length === b.length && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
}

export function changedPolicy(taskId: string, output: string, before: RetrievalPolicy, after: RetrievalPolicy, paths: string[]): PolicyChange | null {
  if (before.keepStructure === after.keepStructure && before.conflictPolicy === after.conflictPolicy) return null
  const describe = (p: RetrievalPolicy) => (p.keepStructure ? '保留目录' : '只取文件') + '、' + (p.conflictPolicy === 'rename' ? '同名改名' : '跳过同名')
  return {
    taskId,
    key: JSON.stringify([taskId, pathKey(output), [...paths].sort(), describe(before), describe(after)]),
    description: `${output} 已有待处理任务。将“${describe(before)}”改为“${describe(after)}”？`,
  }
}

export function queueNotice(added: number, existing: number, updated: number, remaining: number) {
  return [added && `新增 ${added} 个任务`, existing && `${existing} 个任务已在队列`, updated && `已更新 ${updated} 个任务`,
    remaining && `还有 ${remaining} 项待处理`].filter(Boolean).join('，')
}
