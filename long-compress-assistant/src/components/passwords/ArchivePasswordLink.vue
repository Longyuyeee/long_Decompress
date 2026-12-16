<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, shallowRef, watch } from 'vue'
import { invoke } from '@tauri-apps/api/tauri'
import Modal from '@/components/ui/Modal.vue'
import { usePasswordStore } from '@/stores/password'
import { scopeMatches } from '@/utils/vaultScope'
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
const suggested = computed(() => new Set(choices.value.filter(item => scopeMatches(item, [props.path], !!props.batch)).map(item => item.id)))
const file = computed(() => props.path.split(/[\\/]/).pop() || props.path)
let active: AbortController | undefined

function close() {
  active?.abort()
  active = undefined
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
      (props.current ? choices.value[0]?.id : '') || ''
    if (id && !entry.value) message.value = '原条目已失效，请重新选择。'
  } catch {
    if (!request.signal.aborted) error.value = '无法确认归档，请检查文件、分卷和保险箱后重试。'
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
      message.value = '已取消关联，保险箱条目仍保留。'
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
      error.value = '未能验证所选密码，请检查条目及归档是否加密。'
      return
    }
    if (chosen && !vault.entries.some(item => item.id === chosen?.id && item.password === password)) throw Error()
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
    linkArchive(result.identity, chosen.id)
    linked.value = chosen.id
    message.value = '已记住此包，改名后仍可查找。'
  } catch {
    if (active === request) error.value = '未完成操作。请核对文件和保险箱条目后重新打开。'
  } finally {
    if (active === request) { busy.value = false; writing.value = false }
  }
}
</script>

<template>
  <button type="button" class="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10"
    @click.stop="inspect"><i class="pi pi-key" />{{ current ? '保存归档密码' : '关联密码' }}</button>
  <Modal v-if="open" :visible="open" title="归档密码" size="sm" icon="pi pi-key" :layer="nested ? 'nested' : undefined"
    :show-footer="true" @update:visible="!writing && close()">
    <div class="grid min-w-0 gap-3 text-sm text-content" @click.stop>
      <strong class="break-all">{{ file }}</strong>
      <p v-if="busy" role="status" class="text-muted">{{ archive ? '正在核对…' : '正在识别归档内容…' }}</p>
      <template v-if="archive">
        <div v-if="entry" class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary/10 p-3">
          <button v-if="nested" type="button" class="text-primary break-all" :disabled="busy"
            title="在保险箱查看条目" @click.stop="emit('locate', entry.id); close()">
            已关联 · {{ entry.name }} <i class="pi pi-arrow-up-right" />
          </button>
          <span v-else class="break-all">已关联 · {{ entry.name }}</span>
          <button type="button" class="text-xs text-primary" :disabled="busy" @click="confirm('remove')">取消关联</button>
        </div>
        <label class="grid min-w-0 gap-1.5">保险箱条目
          <select v-model="selected" class="min-w-0 w-full rounded-lg border border-subtle bg-input p-2" :disabled="busy">
            <option value="" :disabled="!current">{{ current ? '新建条目' : '请选择要核对的条目' }}</option>
            <option v-for="item in choices" :key="item.id" :value="item.id">{{ suggested.has(item.id) ? '推荐 · ' : '' }}{{ item.name }}</option>
          </select>
        </label>
        <span v-if="suggested.size > 1" class="text-xs text-muted">{{ suggested.size }} 条规则匹配，请手动选择。</span>
        <input v-if="current && !selected" v-model="name" aria-label="新条目名称" class="min-w-0 w-full rounded-lg border border-subtle bg-input p-2" :disabled="busy">
        <span v-if="!choices.length && !current" class="text-xs text-muted">请先在密码保险箱添加条目。</span>
      </template>
      <p v-if="message" role="status" class="text-xs text-primary">{{ message }}</p>
      <p v-if="error" role="alert" class="text-xs text-red-500">{{ error }}</p>
    </div>
    <template #footer>
      <button class="rounded-lg px-3 py-2 text-sm text-muted" :disabled="writing" @click.stop="close">关闭</button>
      <button v-if="archive && canApply" class="rounded-lg border border-subtle px-3 py-2 text-sm text-primary disabled:opacity-50"
        :disabled="busy || !selected" @click.stop="confirm('apply')">仅本次使用</button>
      <button v-if="archive" class="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
        :disabled="busy || (!selected && (!current || !name.trim())) || (!!selected && selected === linked)"
        @click.stop="confirm('save')">{{ linked ? '更新关联' : '记住此包' }}</button>
    </template>
  </Modal>
</template>
