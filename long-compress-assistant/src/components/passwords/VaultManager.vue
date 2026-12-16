<script setup lang="ts">
import { computed, onDeactivated, ref, watch } from 'vue'
import { open, save } from '@tauri-apps/api/dialog'
import Modal from '@/components/ui/Modal.vue'
import { usePasswordStore, type PasswordEntry } from '@/stores/password'
import { useAppStore } from '@/stores/app'
import { activateBackup, backupBeforeChange, backupFolder, backupStatus, reviewBackup, stopBackup, writeBackup, type Review } from '@/utils/vaultBackup'

const props = defineProps<{ mode: 'import' | 'export' | 'cleanup' }>()
const emit = defineEmits<{ close: [] }>()
const vault = usePasswordStore()
const app = useAppStore()
const file = ref('')
const secret = ref('')
const repeat = ref('')
const encrypted = ref(true)
const auto = ref(false)
const busy = ref(false)
const error = ref('')
const preview = ref<Review>()
const selection = ref<number[]>([])
const chosen = ref('')
const target = ref('')
const labels = { new: '新增', duplicate: '已存在', conflict: '冲突 · 保留两份', invalid: '无效' }
const filters = [{ name: 'JSON', extensions: ['json'] }]
const groups = computed(() => {
  const map = new Map<string, PasswordEntry[]>()
  for (const entry of vault.entries) {
    if (!entry.password) continue
    const group = map.get(entry.password) ?? []
    group.push(entry)
    map.set(entry.password, group)
  }
  return [...map.values()].filter(group => group.length > 1)
})
const current = computed(() => groups.value.find(group => group.some(entry => entry.id === chosen.value)))
const merge = computed(() => current.value?.find(entry => entry.id === target.value))
const canSubmit = computed(() => {
  if (props.mode === 'cleanup') return !!merge.value && target.value !== chosen.value
  if (props.mode === 'import' && preview.value) return selection.value.length > 0
  return !!file.value && (!encrypted.value || (!!secret.value && (props.mode === 'import' || secret.value === repeat.value)))
})
function close() {
  if (busy.value) return
  secret.value = repeat.value = ''
  emit('close')
}
onDeactivated(close)
function resetReview() {
  preview.value = undefined
  selection.value = []
  error.value = ''
}
watch([file, secret, encrypted], resetReview)
watch(auto, () => { file.value = ''; encrypted.value = true })
async function choose() {
  error.value = ''
  try {
    const result = props.mode === 'import' ? await open({ multiple: false, filters })
      : auto.value ? await open({ directory: true, multiple: false })
      : await save({ defaultPath: 'Long-' + new Date().toISOString().slice(0, 10) + '.json', filters })
    if (typeof result === 'string') file.value = result
  } catch { error.value = '无法打开选择窗口，请重试。' }
}
async function submit() {
  if (busy.value || !canSubmit.value) return
  busy.value = true
  error.value = ''
  let outcome = ''
  try {
    const key = encrypted.value ? secret.value : ''
    if (props.mode === 'import') {
      if (!preview.value) {
        const plan = await reviewBackup(file.value, key)
        preview.value = plan
        selection.value = plan.rows.filter(row => row.status === 'new').map(row => row.index)
        return
      }
      await backupBeforeChange()
      const result = await reviewBackup(file.value, key, preview.value, [...selection.value])
      await vault.fetchAllData()
      outcome = '已导入 ' + result.imported + ' 条，保留原有条目。'
    } else if (props.mode === 'export') {
      if (auto.value) await activateBackup(file.value, key)
      else await writeBackup(file.value, key)
      outcome = auto.value ? '已备份，本次运行将自动备份保险箱更改。' : '已导出保险箱。'
    } else {
      const keep = merge.value
      const other = current.value?.find(item => item.id === chosen.value)
      if (!keep || !other || keep.id === other.id || keep.password !== other.password) throw Error()
      await vault.updateEntry(keep.id, {
        favorite: keep.favorite || other.favorite,
        notes: [...new Set([keep.notes, other.notes].filter(Boolean))].join('\n'),
        tags: [...new Set([...keep.tags, ...other.tags.filter(tag => !tag.startsWith('long:scope:'))])],
      })
      await vault.deleteEntry(other.id, keep.id)
      outcome = '已合并并转移归档关联。'
    }
  } catch {
    resetReview()
    if (props.mode !== 'export') await vault.fetchAllData()
    error.value = backupStatus.value.startsWith('备份失败') ? backupStatus.value
      : props.mode === 'import' ? '请核对文件、口令和目录权限，重新预览后再试。已导入项会自动跳过。'
      : props.mode === 'cleanup' ? '未完成合并，请核对条目后重试。' : '写入失败，请检查备份目录和剩余空间。'
  } finally { busy.value = false }
  if (outcome) { app.setSuccess(outcome); close() }
}
</script>

<template>
  <Modal :visible="true" size="md" icon="pi pi-shield" :title="({import:'恢复备份',export:'备份保险箱',cleanup:'整理重复密码'})[mode]"
    :show-footer="true" :show-close-button="!busy" :close-on-backdrop="!busy" :close-on-escape="!busy" @update:visible="close">
    <fieldset :disabled="busy" class="grid min-w-0 gap-3 text-sm text-content">
      <template v-if="mode === 'cleanup'">
        <p v-if="!groups.length" class="text-muted">没有重复密码。</p>
        <div v-for="group in groups" :key="group[0].id" class="rounded-xl border border-subtle p-3">
          <div class="mb-2 text-xs text-muted">相同密码 · {{ group.length }} 条</div>
          <label v-for="item in group" :key="item.id" class="flex items-center gap-2 py-1 break-all">
            <input type="radio" name="merge" v-model="chosen" :value="item.id" @change="target = ''">{{ item.name }} · 已用 {{ item.use_count || 0 }} 次
          </label>
        </div>
        <label v-if="current" class="grid gap-1">合并到
          <select v-model="target" class="min-w-0 rounded-lg bg-input p-2">
            <option value="" disabled>选择保留的条目</option>
            <option v-for="item in current.filter(item => item.id !== chosen)" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
        <p v-if="merge" class="text-xs text-muted">保留「{{ merge.name }}」的名称、适用范围和使用统计。合并备注、标签、收藏和归档关联后删除选中条目，其单独统计会移除。</p>
      </template>
      <template v-else>
        <template v-if="mode === 'export'">
          <div v-if="backupFolder" class="grid gap-1 rounded-lg bg-primary/10 p-3">
            <span class="break-all text-xs">自动备份 · {{ backupFolder }} · {{ backupStatus }}</span>
            <button type="button" class="justify-self-start text-primary" @click="stopBackup">关闭自动备份</button>
          </div>
          <label><input type="checkbox" v-model="auto"> 本次运行自动备份</label>
          <p v-if="auto" class="text-xs text-muted">立即生成加密副本，手动增删改和恢复前另存一份。退出后需重新开启。</p>
        </template>
        <button type="button" class="flex min-w-0 items-center gap-2 rounded-xl border border-subtle bg-input p-3 text-left" @click="choose">
          <i class="pi pi-folder-open text-primary" /><span class="break-all">{{ file || (auto ? '选择备份目录' : mode === 'import' ? '选择 JSON 备份' : '选择保存位置') }}</span>
        </button>
        <label v-if="!auto"><input type="checkbox" v-model="encrypted"> 加密备份</label>
        <template v-if="encrypted">
          <input v-model="secret" type="password" autocomplete="off" aria-label="备份口令" placeholder="备份口令" class="rounded-lg bg-input p-2">
          <input v-if="mode === 'export'" v-model="repeat" type="password" autocomplete="off" aria-label="确认口令" placeholder="再次输入备份口令" class="rounded-lg bg-input p-2">
          <p v-if="repeat && secret !== repeat" class="text-red-500">两次输入的口令不一致</p>
        </template>
        <p v-else-if="mode === 'export'" class="text-red-500">文件含明文密码，任何拿到文件的人都能读取。</p>
        <template v-if="preview">
          <strong>已选 {{ selection.length }} / {{ preview.rows.length }} 条</strong>
          <div class="max-h-48 overflow-y-auto rounded-lg border border-subtle p-2">
            <label v-for="row in preview.rows" :key="row.index" class="flex items-center gap-2 p-1.5">
              <input type="checkbox" v-model="selection" :value="row.index" :disabled="row.status === 'duplicate' || row.status === 'invalid'">
              <span class="min-w-0 flex-1 break-all">{{ row.name }}</span><span class="shrink-0 text-xs text-muted">{{ labels[row.status] }}</span>
            </label>
          </div>
        </template>
      </template>
      <p v-if="error" class="text-xs text-red-500" role="alert">{{ error }}</p>
    </fieldset>
    <template #footer>
      <button type="button" class="px-3 py-2 text-sm text-muted" :disabled="busy" @click="close">取消</button>
      <button type="button" class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50" :disabled="busy || !canSubmit" @click="submit">
        {{ busy ? '处理中…' : mode === 'import' ? (preview ? '确认导入' : '预览备份') : mode === 'cleanup' ? '确认合并' : auto ? '备份并开启' : '立即备份' }}
      </button>
    </template>
  </Modal>
</template>
