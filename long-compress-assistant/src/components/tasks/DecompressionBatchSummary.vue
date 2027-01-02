<script setup lang="ts">
import { useDecompressionBatchStore } from '@/stores/decompressionBatch'
import { useAppStore } from '@/stores/app'

defineProps<{ retryCount?: number; attention?: boolean }>()
const batch = useDecompressionBatchStore()
const app = useAppStore()
const emit = defineEmits<{ 'show-failures': []; 'show-all': []; 'retry-failures': [] }>()
</script>

<template>
  <section v-if="retryCount || (!attention && batch.visibleFailureIds.length) || batch.showingFailures" data-testid="decompression-batch-summary"
    class="batch-shortcuts min-w-0 text-xs">
    <div class="flex flex-wrap items-center gap-1">
      <button v-if="!attention && batch.visibleFailureIds.length && !batch.showingFailures" type="button" data-testid="show-batch-failures"
        class="rounded-lg px-2 py-1.5 text-primary hover:bg-primary/10" @click="emit('show-failures')">
        {{ app.t('decompress.batch.show_failures') }}
      </button>
      <button v-if="batch.showingFailures" type="button" data-testid="show-all-decompression-tasks"
        class="rounded-lg px-2 py-1.5 text-primary hover:bg-primary/10" @click="emit('show-all')">
        {{ app.t('decompress.batch.show_all') }}
      </button>
      <button v-if="retryCount ?? batch.visibleFailureIds.length" type="button" data-testid="retry-batch-failures"
        class="rounded-lg px-2 py-1.5 text-primary hover:bg-primary/10" @click="emit('retry-failures')">
        {{ app.t('decompress.batch.retry_failures') }}<span v-if="retryCount"> ({{ retryCount }})</span>
      </button>
    </div>
    <p v-if="batch.showingFailures" class="text-muted">{{ app.t('decompress.batch.filtered') }}</p>
  </section>
</template>
