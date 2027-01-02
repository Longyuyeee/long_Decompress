<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import { PasswordCategory, usePasswordStore } from '@/stores/password'
import { useAppStore } from '@/stores/app'
import DiscardEditsDialog from '@/components/ui/DiscardEditsDialog.vue'
import PasswordScope from './PasswordScope.vue'
import Modal from '@/components/ui/Modal.vue'
import { applyScope, emptyScope, entryScope } from '@/utils/vaultScope'

const props = defineProps<{
  visible: boolean
  entry?: any 
}>()

const emit = defineEmits(['update:visible', 'saved'])

const passwordStore = usePasswordStore()
const appStore = useAppStore()
const isSaving = ref(false)
const discardPrompt = ref(false)
const showPassword = ref(false)
const scope = ref(emptyScope())
const keepOld = ref(false)
const nameInput = ref<HTMLInputElement>()
const passwordInput = ref<HTMLInputElement>()

const form = reactive({
  name: '',
  password: '',
  notes: ''
})

watch(() => props.visible, (isOpening) => {
  discardPrompt.value = false
  showPassword.value = false
  keepOld.value = false
  scope.value = entryScope(props.entry?.tags || [])
  if (!isOpening) form.password = ''
  if (isOpening) {
    if (props.entry) {
      Object.assign(form, {
        name: props.entry.name || '',
        password: props.entry.password || '',
        notes: props.entry.notes || ''
      })
    } else {
      Object.assign(form, {
        name: '',
        password: '',
        notes: ''
      })
    }
  }
}, { immediate: true })

// A hidden choice must not carry over to the next password change.
watch(() => form.password, value => {
  if (value === props.entry?.password) keepOld.value = false
}, { flush: 'sync' })

function requestClose() {
  if (isSaving.value || discardPrompt.value) return
  const original = props.entry
  if (form.name !== (original?.name || '') || form.password !== (original?.password || '')
      || form.notes !== (original?.notes || '')
      || JSON.stringify(scope.value) !== JSON.stringify(entryScope(original?.tags || []))) {
    showPassword.value = false
    discardPrompt.value = true
  } else emit('update:visible', false)
}

function submitWithEnter(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229 || event.repeat) return
  event.preventDefault()
  if (!form.name.trim()) return nameInput.value?.focus()
  if (!form.password) return passwordInput.value?.focus()
  void handleSave()
}

const handleSave = async () => {
  if (discardPrompt.value || isSaving.value || !form.name.trim() || !form.password) return
  isSaving.value = true
  try {
    const tags = applyScope(props.entry?.tags || [], scope.value)
    let saved
    if (props.entry) {
      saved = await passwordStore.updateEntry(props.entry.id, {
        name: form.name.trim(),
        password: form.password,
        notes: form.notes, tags,
      }, keepOld.value)
    } else {
      saved = await passwordStore.addEntry({
        name: form.name.trim(),
        password: form.password,
        notes: form.notes,
        category: PasswordCategory.Other,
        tags,
      })
    }
    emit('saved', saved?.id)
    emit('update:visible', false)
  } catch (e) {
    appStore.setError(appStore.t('vault.entry_error'))
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <Modal 
    :visible="visible" 
    @close="requestClose"
    :title="entry ? appStore.t('vault.edit_title') : appStore.t('vault.add_title')"
    :icon="entry ? 'pi pi-pencil' : 'pi pi-shield'"
    size="sm"
  >
    <div class="password-entry-body space-y-4 bg-modal text-content p-1">
      <!-- 密码名称 -->
      <div class="space-y-1.5">
        <label for="password-entry-name" class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.name') }} *</label>
        <input ref="nameInput" autofocus id="password-entry-name" @keydown.enter="submitWithEnter" v-model="form.name" :aria-invalid="!!form.name && !form.name.trim()" type="text" :placeholder="appStore.t('vault.placeholder.name')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-xs text-content focus:border-primary transition-all shadow-sm">
        <p v-if="form.name && !form.name.trim()" role="alert" class="text-xs text-[var(--work-warning)]">{{ appStore.t('vault.name_required') }}</p>
      </div>

      <!-- 密码正文 -->
      <div class="space-y-1.5 relative">
        <label for="password-entry-password" class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.password') }} *</label>
        <div class="relative group">
          <input ref="passwordInput" id="password-entry-password" @keydown.enter="submitWithEnter" v-model="form.password" :type="showPassword ? 'text' : 'password'" :placeholder="appStore.t('vault.placeholder.password')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-xs text-primary font-mono font-bold focus:border-primary transition-all pr-12 shadow-sm">
          <button type="button" @click="showPassword = !showPassword" :aria-label="showPassword ? appStore.t('vault.action.hide') : appStore.t('vault.action.show')" class="absolute right-4 top-1/2 -translate-y-1/2 text-dim hover:text-primary transition-colors"><i :class="showPassword ? 'pi pi-eye-slash' : 'pi pi-eye' " class="text-xs"></i></button>
        </div>
      </div>

      <!-- 备注说明 -->
      <div class="space-y-1.5">
        <label for="password-entry-notes" class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.notes') }}</label>
        <textarea id="password-entry-notes" v-model="form.notes" rows="2" :placeholder="appStore.t('vault.placeholder.notes')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-sm text-muted focus:border-primary transition-all resize-none shadow-sm"></textarea>
      </div>

      <label v-if="entry && entry.password !== form.password" class="flex items-center gap-2 text-sm text-content">
        <input type="checkbox" data-testid="vault-keep-old" v-model="keepOld">{{ appStore.t('vault.keep_old') }}
      </label>
      <PasswordScope v-if="visible" v-model="scope" />
    </div>
    <template #footer>
        <button @click="requestClose" :disabled="isSaving" class="sheet-cancel">{{ appStore.t('vault.confirm.cancel') }}</button>
        <button data-testid="password-entry-save" @click="handleSave" :disabled="isSaving || !form.name.trim() || !form.password" class="sheet-primary inline-flex items-center justify-center gap-2">
          <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs"></i>
          <span>{{ appStore.t(isSaving ? 'vault.saving' : 'vault.save') }}</span>
        </button>
    </template>
  </Modal>
  <DiscardEditsDialog v-if="visible && discardPrompt" @resume="discardPrompt = false" @discard="emit('update:visible', false)">
    密码信息尚未保存，放弃后将丢失本次修改。
  </DiscardEditsDialog>
</template>
