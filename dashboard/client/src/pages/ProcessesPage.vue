<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, h, computed } from 'vue'
import { useRouter } from 'vue-router'
import { NGrid, NGi, NCard, NTag, NSelect, NScrollbar, NBadge, NSpin, NButton, NDataTable, NPagination, NRadioGroup, NRadioButton, useMessage } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { useProcessStore, useServiceStore } from '../stores'
import { ALL_STATES, STATE_TAG_TYPE, VALID_TRANSITIONS, formatDate, formatDuration } from '../utils'
import { useI18n } from 'vue-i18n'
import type { ProcessDef } from '../api'
import CreateProcessModal from '../components/CreateProcessModal.vue'

const { t } = useI18n()
const router = useRouter()
const message = useMessage()
const processStore = useProcessStore()
const serviceStore = useServiceStore()

const viewMode = ref<'kanban' | 'list'>('kanban')
const filterServiceId = ref<string | null>(null)
const filterEntityType = ref<string | null>(null)
const filterState = ref<string | null>(null)
const showCreateModal = ref(false)
const page = ref(1)
const pageSize = 20

// --- Shared ---

const serviceOptions = () => serviceStore.list.map(s => ({ label: s.label || s.id, value: s.id }))
const entityTypeOptions = () => {
  const types = new Set(serviceStore.list.map(s => s.entityType).filter(Boolean))
  return [...types].map(t => ({ label: t!, value: t! }))
}
const stateOptions = ALL_STATES.map(s => ({ label: s, value: s }))

function goToProcess(id: string) {
  router.push(`/processes/${id}`)
}

// --- Kanban ---

const dragData = ref<{ processId: string; fromState: string } | null>(null)
const dropTargetState = ref<string | null>(null)

function onDragStart(e: DragEvent, proc: ProcessDef) {
  dragData.value = { processId: proc.id, fromState: proc.state }
  e.dataTransfer!.effectAllowed = 'move'
}
function onDragEnd() { dragData.value = null; dropTargetState.value = null }
function onDragOver(e: DragEvent) { e.preventDefault(); e.dataTransfer!.dropEffect = 'move' }
function onDragEnter(state: string) { dropTargetState.value = state }
function onDragLeave(e: DragEvent, state: string) {
  const related = e.relatedTarget as HTMLElement | null
  const currentTarget = e.currentTarget as HTMLElement
  if (!related || !currentTarget.contains(related)) {
    if (dropTargetState.value === state) dropTargetState.value = null
  }
}

async function onDrop(targetState: string) {
  dropTargetState.value = null
  if (!dragData.value) return
  const { processId, fromState } = dragData.value
  dragData.value = null
  if (fromState === targetState) return
  const allowed = VALID_TRANSITIONS[fromState] ?? []
  if (!allowed.includes(targetState)) {
    message.error(t('processes.cannotTransition', { from: fromState, to: targetState }))
    return
  }
  try {
    await processStore.transition(processId, targetState)
    message.success(t('processes.transitioned', { state: targetState }))
  } catch (err: any) {
    message.error(err.message || t('processes.transitionFailed'))
  }
}

function columnForState(state: string) {
  return processStore.kanban.find(c => c.state === state) ?? { state, processes: [], count: 0 }
}

// --- List ---

const columns = computed<DataTableColumns<ProcessDef>>(() => [
  { title: t('common.pid'), key: 'pid', width: 80 },
  { title: t('common.name'), key: 'name', render: (r) => r.name ?? '-' },
  { title: t('common.service'), key: 'serviceId' },
  {
    title: t('common.state'), key: 'state', width: 120,
    render: (r) => h(NTag, { type: STATE_TAG_TYPE[r.state] ?? 'default', size: 'small' }, () => r.state),
  },
  { title: t('common.entity'), key: 'entity', render: (r) => r.entityType ? `${r.entityType}/${r.entityId}` : '-' },
  { title: t('common.created'), key: 'createdAt', render: (r) => formatDate(r.createdAt), width: 180 },
])

// --- Data loading ---

let kanbanUnsub: (() => void) | null = null

function startKanban() {
  kanbanUnsub?.()
  const filter: { serviceId?: string; entityType?: string } = {}
  if (filterServiceId.value) filter.serviceId = filterServiceId.value
  if (filterEntityType.value) filter.entityType = filterEntityType.value
  kanbanUnsub = processStore.subscribeKanban(filter)
}

function fetchList() {
  const filter: Record<string, string | undefined> = {
    limit: String(pageSize),
    offset: String((page.value - 1) * pageSize),
  }
  if (filterState.value) filter.state = filterState.value
  if (filterServiceId.value) filter.serviceId = filterServiceId.value
  processStore.fetchList(filter)
}

function syncData() {
  if (viewMode.value === 'kanban') {
    startKanban()
  } else {
    kanbanUnsub?.()
    kanbanUnsub = null
    fetchList()
  }
}

onMounted(() => {
  serviceStore.fetch()
  syncData()
})
onUnmounted(() => { kanbanUnsub?.() })

watch(viewMode, () => { syncData() })
watch([filterServiceId, filterEntityType], () => {
  if (viewMode.value === 'kanban') startKanban()
  else fetchList()
})
watch([filterState, page], () => {
  if (viewMode.value === 'list') fetchList()
})
</script>

<template>
  <div>
    <!-- Header: view toggle + filters + new button -->
    <div style="display: flex; gap: 12px; margin-bottom: 16px; align-items: center; flex-wrap: wrap">
      <NRadioGroup v-model:value="viewMode" size="small">
        <NRadioButton value="kanban">{{ t('processes.kanbanView') }}</NRadioButton>
        <NRadioButton value="list">{{ t('processes.listView') }}</NRadioButton>
      </NRadioGroup>

      <NSelect
        v-model:value="filterServiceId"
        :options="serviceOptions()"
        :placeholder="t('processes.allServices')"
        clearable
        style="width: 200px"
      />
      <NSelect
        v-if="viewMode === 'kanban'"
        v-model:value="filterEntityType"
        :options="entityTypeOptions()"
        :placeholder="t('processes.allEntityTypes')"
        clearable
        style="width: 200px"
      />
      <NSelect
        v-if="viewMode === 'list'"
        v-model:value="filterState"
        :options="stateOptions"
        :placeholder="t('processes.allStates')"
        clearable
        style="width: 160px"
      />

      <NButton type="primary" @click="showCreateModal = true">{{ t('processes.newProcess') }}</NButton>
    </div>

    <!-- Kanban View -->
    <template v-if="viewMode === 'kanban'">
      <NSpin :show="processStore.loading && processStore.kanban.length === 0">
        <NGrid :x-gap="8" :cols="5" style="min-height: 400px">
          <NGi v-for="state in ALL_STATES" :key="state">
            <NCard
              size="small"
              :style="{
                height: '100%',
                border: dropTargetState === state ? '2px solid #18a058' : undefined,
                transition: 'border 0.15s',
              }"
              @dragover="onDragOver"
              @dragenter="onDragEnter(state)"
              @dragleave="(e: DragEvent) => onDragLeave(e, state)"
              @drop="onDrop(state)"
            >
              <template #header>
                <div style="display: flex; align-items: center; justify-content: space-between">
                  <NTag :type="STATE_TAG_TYPE[state]" size="small">{{ state }}</NTag>
                  <NBadge :value="columnForState(state).count" />
                </div>
              </template>
              <NScrollbar style="max-height: 70vh">
                <NCard
                  v-for="proc in columnForState(state).processes"
                  :key="proc.id"
                  size="small"
                  hoverable
                  draggable="true"
                  :style="{ marginBottom: '8px', cursor: dragData ? 'grabbing' : 'grab' }"
                  @click="goToProcess(proc.id)"
                  @dragstart="(e: DragEvent) => onDragStart(e, proc)"
                  @dragend="onDragEnd"
                >
                  <div style="font-size: 12px; font-weight: 500">[PID-{{ proc.pid }}] {{ proc.name || proc.serviceId }}</div>
                  <div v-if="proc.entityType" style="font-size: 11px; color: var(--text-3)">
                    {{ proc.entityType }}/{{ proc.entityId }}
                  </div>
                  <div v-if="proc.operatorLabel" style="font-size: 11px; color: var(--text-2)">
                    {{ proc.operatorLabel }}
                  </div>
                  <div style="font-size: 11px; color: var(--text-3)">
                    {{ formatDuration(proc.startTime, proc.endTime) }}
                  </div>
                  <div style="font-size: 10px; color: var(--text-4); margin-top: 4px">
                    {{ proc.serviceId }}
                  </div>
                </NCard>
              </NScrollbar>
            </NCard>
          </NGi>
        </NGrid>
      </NSpin>
    </template>

    <!-- List View -->
    <template v-if="viewMode === 'list'">
      <NSpin :show="processStore.loading">
        <NDataTable
          :columns="columns"
          :data="processStore.list"
          :bordered="false"
          :row-props="(row: ProcessDef) => ({ style: 'cursor: pointer', onClick: () => goToProcess(row.id) })"
        />
      </NSpin>

      <div style="display: flex; justify-content: flex-end; margin-top: 16px">
        <NPagination
          v-model:page="page"
          :page-size="pageSize"
          :item-count="processStore.list.length < pageSize ? (page - 1) * pageSize + processStore.list.length : page * pageSize + 1"
        />
      </div>
    </template>

    <CreateProcessModal v-model:show="showCreateModal" />
  </div>
</template>
