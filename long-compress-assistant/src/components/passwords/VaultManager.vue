<script setup lang="ts">
import { computed, onDeactivated, ref, watch } from 'vue'
import { open, save } from '@tauri-apps/api/dialog'
import { scopeSummary } from '@/utils/vaultScope'
import Modal from '@/components/ui/Modal.vue'
import { usePasswordStore, type PasswordEntry } from '@/stores/password'
import { useAppStore } from '@/stores/app'
import { activateBackup, backupBeforeChange, backupFolder, backupStatus, reviewBackup, stopBackup, writeBackup, type Review } from '@/utils/vaultBackup'

const props = defineProps<{ mode: 'import' | 'export' | 'cleanup' }>()
const emit = defineEmits<{ close: [] }>()
const vault = usePasswordStore()
const app = useAppStore()
const tr = (zh:string,en:string) => app.language === 'en-US' ? en : zh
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
const labels = computed(() => ({ new: tr('新增','New'), duplicate: tr('已存在','Existing'), conflict: tr('冲突 · 保留两份','Conflict · Keep both'), invalid: tr('无效','Invalid') }))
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
const current = computed(() => groups.value.find(group => group.some(entry => entry.id === target.value)))
function chooseKeeper(group: PasswordEntry[], keep: PasswordEntry) {
  target.value = keep.id
  chosen.value = group.length === 2 ? group.find(item => item !== keep)!.id : ''
}
function describe(item: PasswordEntry) {
  return scopeSummary(item.tags, app.language) || tr('不限范围','Any archive')
}
const merge = computed(() => current.value?.find(entry => entry.id === target.value))
const canSubmit = computed(() => {
  if (props.mode === 'cleanup') return !!merge.value && target.value !== chosen.value && !!current.value?.some(item => item.id === chosen.value)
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
  } catch { error.value = tr('无法打开选择窗口，请重试。','Unable to open the picker. Try again.') }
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
      outcome = tr('已导入 ' + result.imported + ' 条，保留原有条目。', 'Imported ' + result.imported + ' entries. Existing entries kept.')
    } else if (props.mode === 'export') {
      if (auto.value) await activateBackup(file.value, key)
      else await writeBackup(file.value, key)
      outcome = auto.value ? tr('已备份，本次运行将自动备份保险箱更改。','Automatic backup is on for this session.') : tr('已导出保险箱。','Vault backed up.')
    } else {
      const keep = merge.value
      const other = current.value?.find(item => item.id === chosen.value)
      if (!keep || !other || keep.id === other.id || keep.password !== other.password) throw Error()
      // The encrypted records live in separate files. A retry after deleting the
      // second file failed must preserve the entire (possibly multiline) note once.
      const notes = keep.notes || ''
      const extra = other.notes || ''
      const alreadyIncluded = notes === extra || notes.endsWith('\n' + extra)
      await vault.updateEntry(keep.id, {
        favorite: keep.favorite || other.favorite,
        notes: !extra || alreadyIncluded ? notes : [notes, extra].filter(Boolean).join('\n'),
        tags: [...new Set([...keep.tags, ...other.tags.filter(tag => !tag.startsWith('long:scope:'))])],
      })
      await vault.deleteEntry(other.id, keep.id)
      outcome = tr('已合并并转移归档关联。','Entries merged and archive links transferred.')
    }
  } catch {
    resetReview()
    if (props.mode !== 'export') await vault.fetchAllData()
    error.value = backupStatus.value.startsWith('备份失败') ? backupStatus.value
      : props.mode === 'import' ? tr('请核对文件、口令和目录权限，重新预览后再试。已导入项会自动跳过。','Check the file, passphrase and folder permissions. Preview again to skip imported entries.')
      : props.mode === 'cleanup' ? tr('未完成合并，请核对条目后重试。','Merge failed. Check the entries and retry.') : tr('写入失败，请检查备份目录和剩余空间。','Check the backup folder and available space.')
  } finally { busy.value = false }
  if (outcome) { app.setSuccess(outcome); close() }
}
</script>

<template>
  <Modal :visible="true" size="md" icon="pi pi-shield" :title="({import:tr('恢复备份','Restore backup'),export:tr('备份保险箱','Back up vault'),cleanup:tr('整理重复密码','Merge duplicates')})[mode]"
    :show-footer="true" :show-close-button="!busy" :close-on-backdrop="!busy" :close-on-escape="!busy" @update:visible="close">
    <fieldset :disabled="busy" class="grid min-w-0 gap-3 text-sm text-content">
      <template v-if="mode === 'cleanup'">
        <p v-if="!groups.length" class="text-muted">{{ tr('没有重复密码。','No duplicate passwords.') }}</p>
        <strong v-else>{{ tr('选择要保留的记录','Choose which entry to keep') }}</strong>
        <div v-for="group in groups" :key="group[0].id" class="grid min-w-0 gap-2">
          <div v-if="groups.length > 1" class="text-xs text-muted">{{ tr('相同密码','Same password') }} · {{ group.length }}</div>
          <label v-for="(item, index) in group" :key="item.id" class="flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border p-3"
            :class="item.id === target ? 'border-primary bg-primary/10' : 'border-subtle'">
            <input type="radio" name="merge" :checked="target === item.id" :value="item.id" @change="chooseKeeper(group, item)">
            <span class="grid min-w-0 flex-1 gap-1 break-all">
              <span><strong>{{ index + 1 }}. {{ item.name }}</strong> · {{ tr('已用 ' + item.use_count + ' 次', item.use_count + ' uses') }}</span>
              <span class="text-xs text-muted">{{ describe(item) }}</span>
              <span v-if="item.notes" class="text-xs text-muted">{{ item.notes }}</span>
            </span>
            <strong v-if="target === item.id" class="text-xs">{{ tr('保留','Keep') }}</strong>
            <strong v-else-if="chosen === item.id" class="text-xs">{{ tr('合并后删除','Remove after merge') }}</strong>
          </label>
          <label v-if="current === group && group.length > 2" class="grid gap-1">{{ tr('合并后删除哪条？','Which entry should be removed?') }}
            <select v-model="chosen" class="min-w-0 rounded-lg bg-input p-2">
              <option value="" disabled>{{ tr('选择一条记录','Choose one entry') }}</option>
              <option v-for="(item,index) in group" :key="item.id" :value="item.id" :disabled="item.id===target">{{ index+1 }}. {{ item.name }} · {{ describe(item) }}</option>
            </select>
          </label>
        </div>
        <p v-if="canSubmit" class="text-xs text-muted">{{ tr('只保留所选记录的名称、适用范围和使用次数。备注、标签、收藏和压缩包关联会合并。','Only the chosen name, scope and usage count are kept. Notes, tags, favorites and archive links are combined.') }}</p>
      </template>
      <template v-else>
        <template v-if="mode === 'export'">
          <div v-if="backupFolder" class="grid gap-1 rounded-lg bg-primary/10 p-3">
            <span class="break-all text-xs">{{ tr('自动备份 · ','Automatic backup · ') }}{{ backupFolder }} · {{ backupStatus }}</span>
            <button type="button" class="justify-self-start text-primary" @click="stopBackup">{{ tr('关闭自动备份','Disable automatic backup') }}</button>
          </div>
          <label><input type="checkbox" v-model="auto"> {{ tr('本次运行自动备份','Automatic backup this session') }}</label>
          <p v-if="auto" class="text-xs text-muted">{{ tr('现在备份一次，之后每次修改前自动备份。退出软件后停止。','Back up now and before each change until you exit.') }}</p>
        </template>
        <button type="button" class="flex min-w-0 items-center gap-2 rounded-xl border border-subtle bg-input p-3 text-left" @click="choose">
          <i class="pi pi-folder-open text-primary" /><span class="break-all">{{ file || (auto ? tr('选择备份目录','Choose backup folder') : mode === 'import' ? tr('选择 JSON 备份','Choose JSON backup') : tr('选择保存位置','Choose destination')) }}</span>
        </button>
        <label v-if="!auto"><input type="checkbox" v-model="encrypted"> {{ tr('加密备份','Encrypt backup') }}</label>
        <template v-if="encrypted">
          <input v-model="secret" type="password" autocomplete="off" :aria-label="tr('备份口令','Backup passphrase')" :placeholder="tr('备份口令','Backup passphrase')" class="rounded-lg bg-input p-2">
          <input v-if="mode === 'export'" v-model="repeat" type="password" autocomplete="off" :aria-label="tr('确认口令','Confirm passphrase')" :placeholder="tr('再次输入备份口令','Repeat passphrase')" class="rounded-lg bg-input p-2">
          <p v-if="repeat && secret !== repeat" class="text-red-500">{{ tr('两次输入的口令不一致','Passphrases do not match.') }}</p>
        </template>
        <p v-else-if="mode === 'export'" class="text-red-500">{{ tr('文件含明文密码，任何拿到文件的人都能读取。','Anyone with this file can read your passwords.') }}</p>
        <template v-if="preview">
          <strong>{{ tr('已选 ','Selected ') }}{{ selection.length }} / {{ preview.rows.length }}</strong>
          <div class="max-h-48 overflow-y-auto rounded-lg border border-subtle p-2">
            <label v-for="row in preview.rows" :key="row.index" class="flex items-center gap-2 p-1.5">
              <input type="checkbox" v-model="selection" :value="row.index" :disabled="row.status === 'duplicate' || row.status === 'invalid'">
              <span class="min-w-0 flex-1 break-all">{{ row.name }}</span><span class="shrink-0 text-xs text-muted">{{ labels[row.status] }}</span>
            </label>
          </div>
        </template>
      </template>
    </fieldset>
    <template #footer>
      <p v-if="error" class="w-full break-words text-left text-xs text-red-500" role="alert">{{ error }}</p>
      <button type="button" class="px-3 py-2 text-sm text-muted" :disabled="busy" @click="close">{{ tr('取消','Cancel') }}</button>
      <button type="button" class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50" :disabled="busy || !canSubmit" @click="submit">
        {{ busy ? tr('处理中…','Working…') : mode === 'import' ? (preview ? tr('确认导入','Import') : tr('预览备份','Preview backup')) : mode === 'cleanup' ? tr('确认合并','Merge') : auto ? tr('备份并开启','Back up and enable') : tr('立即备份','Back up now') }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
:deep(.dialog-actions) { flex-wrap: wrap; gap: .4rem; }
</style>
