<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import { PasswordCategory, usePasswordStore } from '@/stores/password'
import { useAppStore } from '@/stores/app'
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
const showPassword = ref(false)
const scope = ref(emptyScope())
const keepOld = ref(false)

const form = reactive({
  name: '',
  password: '',
  notes: ''
})

watch(() => props.visible, (isOpening) => {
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

const handleSave = async () => {
  if (!form.name || !form.password) return
  isSaving.value = true
  try {
    const tags = applyScope(props.entry?.tags || [], scope.value)
    if (props.entry) {
      await passwordStore.updateEntry(props.entry.id, {
        name: form.name,
        password: form.password,
        notes: form.notes, tags,
      }, keepOld.value)
    } else {
      await passwordStore.addEntry({
        name: form.name,
        password: form.password,
        notes: form.notes,
        category: PasswordCategory.Other,
        tags,
      })
    }
    emit('saved')
    emit('update:visible', false)
  } catch (e) {
    appStore.setError('保存失败，请检查保险箱后重试。')
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <Modal 
    :visible="visible" 
    @update:visible="val => emit('update:visible', val)"
    :title="entry ? appStore.t('vault.edit_title') : appStore.t('vault.add_title')"
    :icon="entry ? 'pi pi-pencil' : 'pi pi-shield'"
    size="sm"
  >
    <div class="password-entry-body space-y-4 bg-modal text-content p-1">
      <!-- 密码名称 -->
      <div class="space-y-1.5">
        <label class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.name') }} *</label>
        <input v-model="form.name" type="text" :placeholder="appStore.t('vault.placeholder.name')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-xs text-content focus:border-primary transition-all shadow-sm">
      </div>

      <!-- 密码正文 -->
      <div class="space-y-1.5 relative">
        <label class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.password') }} *</label>
        <div class="relative group">
          <input v-model="form.password" :type="showPassword ? 'text' : 'password'" :placeholder="appStore.t('vault.placeholder.password')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-xs text-primary font-mono font-bold focus:border-primary transition-all pr-12 shadow-sm">
          <button type="button" @click="showPassword = !showPassword" :aria-label="showPassword ? appStore.t('vault.action.hide') : appStore.t('vault.action.show')" class="absolute right-4 top-1/2 -translate-y-1/2 text-dim hover:text-primary transition-colors"><i :class="showPassword ? 'pi pi-eye-slash' : 'pi pi-eye' " class="text-xs"></i></button>
        </div>
      </div>

      <!-- 备注说明 -->
      <div class="space-y-1.5">
        <label class="text-xs font-black text-muted uppercase tracking-widest ml-1">{{ appStore.t('vault.column.notes') }}</label>
        <textarea v-model="form.notes" rows="2" :placeholder="appStore.t('vault.placeholder.notes')" class="w-full bg-input border border-subtle rounded-xl px-4 py-2.5 text-sm text-muted focus:border-primary transition-all resize-none shadow-sm"></textarea>
      </div>

      <label v-if="entry && entry.password !== form.password" class="flex items-center gap-2 text-sm text-content">
        <input type="checkbox" v-model="keepOld">保留旧密码及其归档关联
      </label>
      <details v-if="visible" class="rounded-xl border border-subtle px-3 py-2 text-sm">
        <summary class="cursor-pointer font-bold text-content">适用范围</summary>
        <div class="mt-3 grid gap-2 text-muted">
          <label>来源目录及子目录<input v-model="scope.folder" placeholder="可选" class="w-full rounded-lg bg-input p-2"></label>
          <label>文件名包含<input v-model="scope.name" placeholder="可选" class="w-full rounded-lg bg-input p-2"></label>
          <label>工作流名称<input v-model="scope.workflow" placeholder="可选" class="w-full rounded-lg bg-input p-2"></label>
          <label><input v-model="scope.batch" type="checkbox"> 仅在多选时推荐</label>
          <span class="text-xs">满足全部条件时标记为推荐。由你选择使用，保留原有解压设置。</span>
        </div>
      </details>
    </div>
    <template #footer>
        <button @click="emit('update:visible', false)" class="sheet-cancel">{{ appStore.t('vault.confirm.cancel') }}</button>
        <button data-testid="password-entry-save" @click="handleSave" :disabled="isSaving || !form.name || !form.password" class="sheet-primary inline-flex items-center justify-center gap-2">
          <i v-if="isSaving" class="pi pi-spin pi-spinner text-xs"></i>
          <span>{{ isSaving ? appStore.t('form.sync') : (entry ? appStore.t('form.update') : appStore.t('form.commit')) }}</span>
        </button>
    </template>
  </Modal>
</template>
