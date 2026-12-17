<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, shallowRef, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import Modal from '@/components/ui/Modal.vue'
import { usePasswordStore } from '@/stores/password'
import { useAppStore } from '@/stores/app'
import PasswordEntryModal from './PasswordEntryModal.vue'
import { entryScope, scopeMatches, scopeSummary } from '@/utils/vaultScope'
import { identifyArchive, linkedEntryId, linkArchive } from '@/utils/linkedArchive'

const props = defineProps<{
  path: string
  current?: string
  canApply?: boolean
  encoding?: string
  nested?: boolean
  batch?: boolean
}>()
const emit = defineEmits<{ apply: [password: string]; locate: [id: string] }>()
const app = useAppStore()
const tr = (zh:string, en:string) => app.language === 'en-US' ? en : zh
const vault = usePasswordStore()
const open = ref(false)
const busy = ref(false)
const writing = ref(false)
const message = ref('')
const error = ref('')
const selected = ref('')
const name = ref('')
const archive = shallowRef<Awaited<ReturnType<typeof identifyArchive>>>()
const linked = ref('')
const entry = computed(() => vault.entries.find(item => item.id === linked.value))
const choices = computed(() => props.current ? vault.entries.filter(item => item.password === props.current) : vault.entries)
const creating = ref(false)
const empty = computed(() => !!archive.value && !choices.value.length && !props.current)
const selectedScope = computed(() => scopeSummary(choices.value.find(item => item.id === selected.value)?.tags, app.language))
function choiceLabel(item: (typeof vault.entries)[number]) {
  const scope = entryScope(item.tags || [])
  const folder = scope.folder.split(/[\\/]/).filter(Boolean).at(-1)
  return [item.name, folder, scope.name, scope.workflow].filter(Boolean).join(' · ')
}
function selectCreated(id?: string) {
  if (id && active && vault.isUnlocked) selected.value = id
}
const suggested = computed(() => new Set(choices.value.filter(item => scopeMatches(item, [props.path], !!props.batch)).map(item => item.id)))
const file = computed(() => props.path.split(/[\\/]/).pop() || props.path)
let active: AbortController | undefined

function close() {
  active?.abort()
  active = undefined
  creating.value = false
  open.value = false
  archive.value = undefined
  busy.value = false
  writing.value = false
}
onDeactivated(close)
onBeforeUnmount(close)
watch(() => [props.path, props.current], close)
async function inspect() {
  close()
  const request = active = new AbortController()
  error.value = message.value = selected.value = linked.value = ''
  name.value = file.value
  open.value = busy.value = true
  try {
    await vault.checkUnlockStatus()
    request.signal.throwIfAborted()
    if (!vault.isUnlocked) throw Error()
    const result = await identifyArchive(props.path, request.signal)
    request.signal.throwIfAborted()
    const id = linkedEntryId(result.identity)
    linked.value = id || ''
    archive.value = result
    selected.value = choices.value.find(item => item.id === id)?.id ||
      (props.current && choices.value.length === 1 ? choices.value[0]?.id : '') || ''
    if (id && !entry.value) message.value = tr('这条密码已失效，请重新选择。','This password is no longer available. Choose another.')
  } catch {
    if (!request.signal.aborted) error.value = tr('无法确认归档，请检查文件、分卷和保险箱后重试。','Check the archive, its volumes and the vault, then try again.')
  } finally {
    if (active === request) { busy.value = false; writing.value = false }
  }
}
async function confirm(action: 'save' | 'apply' | 'remove') {
  const request = active
  const result = archive.value
  if (!request || !result || busy.value) return
  busy.value = true
  message.value = error.value = ''
  try {
    await result.assertUnchanged()
    if (action === 'remove') {
      linkArchive(result.identity)
      linked.value = selected.value = ''
      message.value = app.t('link.unlinked')
      return
    }
    let chosen = choices.value.find(item => item.id === selected.value)
    const password = chosen?.password || (!selected.value && props.current)
    if (!password || !vault.isUnlocked) throw Error()
    const verified = await invoke<boolean>('verify_archive_password', {
      taskId: crypto.randomUUID(), filePath: props.path, password, zipPasswordEncoding: props.encoding || null,
    })
    await result.assertUnchanged()
    if (!verified) {
      error.value = app.t('link.wrong')
      return
    }
    if (chosen && !vault.entries.some(item => item.id === chosen?.id && item.password === password)) throw Error()
    request.signal.throwIfAborted()
    if (!vault.isUnlocked) throw Error()
    if (action === 'apply') {
      emit('apply', password)
      close()
      return
    }
    if (!chosen) {
      writing.value = true
      chosen = await vault.addEntry({ name: name.value.trim(), password, tags: [], category: 'General', favorite: false })
      if (request.signal.aborted) return
      selected.value = chosen.id
      await result.assertUnchanged()
    }
    request.signal.throwIfAborted()
    if (!vault.isUnlocked) throw Error()
    linkArchive(result.identity, chosen.id)
    linked.value = chosen.id
    if (props.canApply) {
      emit('apply', password)
      close()
    }
  } catch {
    if (active === request) error.value = app.t('link.failed')
  } finally {
    if (active === request) { busy.value = false; writing.value = false }
  }
}
</script>

<template>
  <button type="button" class="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10"
    @click.stop="inspect"><i class="pi pi-key" />{{ current ? app.t('link.save') : app.t('link.link') }}</button>
  <PasswordEntryModal v-if="creating" v-model:visible="creating" @saved="selectCreated" />
  <Modal v-if="open && !creating" :visible="open" :title="app.t('link.title')" size="sm" icon="pi pi-key" :layer="nested ? 'nested' : undefined"
    :show-footer="true" @update:visible="!writing && close()">
    <div class="grid min-w-0 gap-3 text-sm text-content" @click.stop>
      <strong class="break-all">{{ file }}</strong>
      <p v-if="busy" role="status" class="text-muted">{{ archive ? app.t('link.verifying') : app.t('link.checking') }}</p>
      <template v-if="archive">
        <div v-if="entry" class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/10 p-3">
          <button v-if="nested" type="button" class="text-primary break-all" :disabled="busy"
            :title="app.t('link.locate')" @click.stop="emit('locate', entry.id); close()">
            {{ app.t('link.linked') }} · {{ entry.name }} <i class="pi pi-arrow-up-right" />
          </button>
          <span v-else class="break-all">{{ app.t('link.linked') }} · {{ entry.name }}</span>
          <button type="button" class="text-xs text-primary" :disabled="busy" @click="confirm('remove')">{{ app.t('link.unlink') }}</button>
        </div>
        <label v-if="!empty" class="grid min-w-0 gap-1.5">{{ app.t('link.entry') }}
          <select v-model="selected" class="min-w-0 w-full rounded-lg border border-subtle bg-input p-2" :disabled="busy">
            <option value="" :disabled="!current">{{ current ? app.t('link.new') : app.t('link.pick') }}</option>
            <option v-for="item in choices" :key="item.id" :value="item.id">{{ suggested.has(item.id) ? app.t('link.recommend') : '' }}{{ choiceLabel(item) }}</option>
          </select>
        </label>
        <p v-if="selected && selectedScope" class="break-all text-xs text-muted" role="status">{{ selectedScope }}</p>
        <span v-if="suggested.size > 1" class="text-xs text-muted">{{ app.t('link.matches').replace('{0}', String(suggested.size)) }}</span>
        <input v-if="current && !selected" v-model="name" :aria-label="app.t('link.entry_name')" class="min-w-0 w-full rounded-lg border border-subtle bg-input p-2" :disabled="busy">
        <span v-if="!choices.length && !current" class="text-xs text-muted">{{ tr('保险箱还没有密码。','No passwords in the vault yet.') }}</span>
      </template>
      <p v-if="message" role="status" class="text-xs text-primary">{{ message }}</p>
      <p v-if="error" role="alert" class="text-xs text-red-500">{{ error }}</p>
    </div>
    <template #footer>
      <button class="rounded-lg px-3 py-2 text-sm text-muted" :disabled="writing" @click.stop="close">{{ empty ? tr('返回任务','Back') : app.t('link.close') }}</button>
      <button v-if="empty" type="button" class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white" data-testid="link-create" @click.stop="creating = true">{{ tr('添加密码','Add password') }}</button>
      <button v-if="archive && !empty && canApply" class="rounded-lg border border-subtle px-3 py-2 text-sm text-primary disabled:opacity-50"
        :disabled="busy || !selected" @click.stop="confirm('apply')">{{ app.t('link.once') }}</button>
      <button v-if="archive && !empty" class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
        :disabled="busy || (!selected && (!current || !name.trim())) || (!!selected && selected === linked)"
        @click.stop="confirm('save')">{{ canApply ? (linked ? tr('使用并更新关联','Use and update link') : tr('使用并记住此包','Use and remember')) : linked ? tr('更新关联','Update link') : tr('记住此包','Remember archive') }}</button>
    </template>
  </Modal>
</template>
