<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { prepareHeaderArt, type HeaderMode } from '@/utils/headerArt'

const app = useAppStore()
const choices = computed(() => [
  { id: 'theme', label: app.t('art.theme') },
  { id: 'custom', label: app.t('art.custom') },
  { id: 'hidden', label: app.t('art.hidden') },
] as const)
const mode = computed(() => app.settings.headerMode === 'custom' && !app.headerImage ? 'theme' : app.settings.headerMode || 'theme')
const picker = ref<HTMLInputElement>()
const loading = ref(false)
const position = ref(50)
watch(() => app.settings.headerPosition, value => { position.value = value ?? 50 }, { immediate: true })
function choose(value: HeaderMode) {
  if (value === 'custom' && !app.headerImage) picker.value?.click()
  else app.updateSettings({ headerMode: value })
}
async function onImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || loading.value) return
  loading.value = true
  try {
    app.replaceHeaderArt(await prepareHeaderArt(file))
  } catch (error) {
    app.setError(app.language === 'en-US' ? app.t('art.error') : error instanceof Error ? error.message : '图片加载失败，请换一张')
  } finally {
    loading.value = false
  }
}
function previewPosition(event: Event) {
  const input = event.target as HTMLInputElement
  input.closest('main')?.style.setProperty('--art-y', input.value + '%')
}
</script>

<template>
  <div class="settings-option-row header-art" data-testid="header-art">
    <span class="text-xs font-bold text-muted">{{ app.t('art.title') }}</span>
    <div class="art-options">
      <input ref="picker" type="file" hidden accept="image/jpeg,image/png,image/webp" :aria-label="app.t('art.pick')" @change="onImage">
      <div class="art-actions" role="group" :aria-label="app.t('art.title')">
        <button v-for="choice in choices" :key="choice.id" type="button" :disabled="loading"
          :aria-pressed="mode === choice.id" @click="choose(choice.id)">
          {{ choice.id === 'custom' && loading ? app.t('art.loading') : choice.label }}
        </button>
      </div>
      <div v-if="mode === 'custom'" class="art-editor">
        <div class="art-preview" :style="{ backgroundImage: 'url(' + app.headerImage + ')', backgroundPositionY: position + '%' }" />
        <div class="art-actions">
          <button type="button" :disabled="loading" @click="picker?.click()">{{ app.t('art.change') }}</button>
          <button type="button" :disabled="loading" @click="app.replaceHeaderArt('')">{{ app.t('art.remove') }}</button>
          <label>{{ app.t('art.position') }}
            <input v-model.number="position" type="range" min="0" max="100"
              @input="previewPosition" @change="app.updateSettings({ headerPosition: position })">
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-option-row.header-art { align-items: start; }
.header-art > span { color: var(--text-base); font-size: .8125rem; align-self: start; padding-top: .5rem; }
.art-options { min-width: 0; width: 100%; }
.art-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.art-actions button {
  background: var(--bg-input); color: var(--text-base); font-size: .8125rem;
  border-radius: .55rem; border: 1px solid var(--border-subtle); padding: .5rem .75rem;
}
.art-actions button:is(:hover,[aria-pressed=true]) { border-color: var(--dynamic-accent); }
.art-actions button[aria-pressed=true] {
  background: color-mix(in srgb, var(--dynamic-accent) 14%, var(--bg-input)); font-weight: 700;
  box-shadow: inset 0 -2px var(--dynamic-accent);
}
.art-actions label { display:flex; align-items:center; flex:1; min-width: min(100%, 12rem); gap: .625rem; font-size: .8125rem; white-space:nowrap; }
.art-actions input { min-width: 0; flex: 1; accent-color: var(--dynamic-accent); }
.art-editor { margin-top: .75rem; padding: .625rem; border: 1px solid var(--border-subtle); border-radius: .75rem; }
.art-preview {
  background-size: cover; background-position-x: center; aspect-ratio: 6.78;
  mask-image: linear-gradient(90deg, transparent, black 31%, black 69%, transparent);
  margin: 0 auto .625rem; max-width: 34rem;
}
</style>
