import { pathKey } from './resultLocation'
import { cleanWorkflowPlan, normalizeWorkflowPlan } from './workflow'
import type { WorkflowPlan } from '@/types/workflow'
import type { WorkflowQueueItem, WorkflowScheduleRule } from '@/types/workflowTrigger'

const canonicalPaths = (paths: string[]) => JSON.stringify([...new Set(paths.map(pathKey))].sort())

export function matchesSchedule(item: WorkflowQueueItem, rule: WorkflowScheduleRule, plan?: WorkflowPlan) {
  if (!plan || rule.id !== item.ruleId || plan.id !== item.plan.id ||
      pathKey(rule.outputDirectory) !== pathKey(item.outputDirectory) ||
      canonicalPaths(rule.paths) !== canonicalPaths(item.paths)) return false
  return samePlanSteps(item.plan, plan)
}

export function samePlanSteps(first: WorkflowPlan, second: WorkflowPlan) {
  const steps = (value: WorkflowPlan) => JSON.stringify(cleanWorkflowPlan(normalizeWorkflowPlan(value)).steps,
    (_, field) => field && typeof field === 'object' && !Array.isArray(field)
      ? Object.fromEntries(Object.entries(field).sort(([a], [b]) => a.localeCompare(b))) : field)
  return steps(first) === steps(second)
}
