<script setup lang="ts">
import { open } from '@tauri-apps/api/shell'
import { invoke } from '@tauri-apps/api/tauri'
import { useAppStore } from '@/stores/app'
import { portableDataDir } from '@/utils/edition'
import HelpHint from '@/components/ui/HelpHint.vue'

const props = defineProps<{ version?: string }>()
const app = useAppStore()
async function openLocation() {
  try {
    if (props.version) await open('https://github.com/Longyuyeee/long_Decompress/releases/latest')
    else await invoke('open_in_explorer', { path: portableDataDir })
  } catch (error) {
    app.setError(String(error))
  }
}
</script>

<template>
  <div class="portable-info">
    <i class="mark pi" :class="version ? 'pi-box' : 'pi-folder'" aria-hidden="true" />
    <div class="content">
      <strong>{{ version ? 'Long解压' : '本地资料' }}</strong>
      <span class="chip">便携版</span>
      <small v-if="version">当前版本　{{ version === '—' ? version : 'v' + version }}　·　Windows x64</small>
      <small v-else :title="portableDataDir">保存在程序旁的 Data 文件夹
        <HelpHint label="换电脑时如何迁移密码">保险箱由当前 Windows 账户保护。换电脑前，请在原账户导出加密备份，再用全新解压的便携版导入。</HelpHint>
      </small>
    </div>
    <button type="button" :class="{ primary: version }" :data-testid="version ? 'portable-releases' : 'portable-data'" @click="openLocation">
      <i class="pi" :class="version ? 'pi-external-link' : 'pi-folder-open'" aria-hidden="true" />
      {{ version ? '查看新版本' : '打开资料文件夹' }}
    </button>
  </div>
  <p v-if="version" class="update-tip">
    <i class="pi pi-info-circle" aria-hidden="true" />
    更新前先退出软件。保留 Data 文件夹，只替换程序和 resources 文件夹。
  </p>
</template>

<style scoped>
.portable-info {
  margin-bottom: 1.125rem;
  display: flex;
  align-items: center;
  gap: .75rem;
  flex-wrap: wrap;
  padding: .95rem 1rem;
  background: linear-gradient(115deg, color-mix(in srgb, var(--dynamic-accent) 9%, var(--bg-input)), var(--bg-input));
  border: 1px solid color-mix(in srgb, var(--dynamic-accent) 21%, transparent);
  border-radius: .875rem;
}
.mark {
  display: grid;
  place-items: center;
  width: 2.375rem;
  height: 2.375rem;
  border-radius: .75rem;
  background: color-mix(in srgb, var(--dynamic-accent) 11%, transparent);
  color: var(--dynamic-accent);
  font-size: 1.125rem;
}
.content { min-width: 0; flex: 1 1 12rem; overflow-wrap: anywhere; }
strong { font-weight: 750; font-size: .875rem; }
small { display: block; font-size: .75rem; color: var(--text-muted); margin-top: .125rem; }
.chip {
  font-size: .6875rem;
  font-weight: bold;
  padding: .125rem .5rem;
  display: inline-block;
  border-radius: .44rem;
  background: color-mix(in srgb, var(--dynamic-accent) 12%, transparent);
  color: var(--dynamic-accent);
  margin-left: .5rem;
  vertical-align: 1px;
}
button {
  min-height: 2.125rem;
  font-weight: bold;
  display: flex;
  gap: .44rem;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--dynamic-accent) 30%, transparent);
  padding: .375rem .8rem;
  font-size: .75rem;
  border-radius: .625rem;
  background: var(--bg-input);
  color: var(--dynamic-accent);
}
button.primary { background: var(--dynamic-accent); color: var(--accent-ink); border: none; }
button:hover { border-color: currentColor; filter: brightness(1.08); }
.update-tip { display: flex; align-items: baseline; gap: .5rem; font-size: .75rem; color: var(--text-muted); line-height: 1.7; overflow-wrap: anywhere; }
.update-tip i { color: var(--dynamic-accent); }
@container (max-width: 28rem) {
  .portable-info { padding: .75rem; gap: .625rem; }
  .content { flex-basis: 60%; }
  button { width: 100%; }
}
</style>
