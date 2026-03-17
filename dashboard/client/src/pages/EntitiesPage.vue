<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, h } from 'vue'
import { useRouter } from 'vue-router'
import { NDataTable, NSelect, NTag, NSpin, NCard, NSwitch, NRadioGroup, NRadioButton } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { GraphChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import { useEntityStore, useServiceStore, useEntityNetworkStore } from '../stores'
import { formatDate } from '../utils'
import { useI18n } from 'vue-i18n'
import type { DossierSearchResult } from '../api'

use([CanvasRenderer, GraphChart, TooltipComponent, LegendComponent])

const { t } = useI18n()
const router = useRouter()
const entityStore = useEntityStore()
const serviceStore = useServiceStore()
const networkStore = useEntityNetworkStore()

const viewMode = ref<'list' | 'network'>('list')
const filterEntityType = ref<string | null>(null)
const filterLifecycle = ref<string | null>(null)
const showEdgeLabels = ref(true)

// --- Shared ---

const entityTypeOptions = () => {
  const types = new Set(serviceStore.list.map(s => s.entityType).filter(Boolean))
  return [...types].map(t => ({ label: t!, value: t! }))
}

const lifecycleOptions = [
  { label: 'DRAFT', value: 'DRAFT' },
  { label: 'ACTIVE', value: 'ACTIVE' },
  { label: 'ARCHIVED', value: 'ARCHIVED' },
]

const lifecycleTagType: Record<string, 'default' | 'success' | 'warning'> = {
  DRAFT: 'default',
  ACTIVE: 'success',
  ARCHIVED: 'warning',
}

// --- List view ---

function extractDataKeys(list: DossierSearchResult[]): string[] {
  const keySet = new Set<string>()
  for (const item of list) {
    if (item.data && typeof item.data === 'object') {
      for (const key of Object.keys(item.data)) {
        if (!key.startsWith('_')) keySet.add(key)
      }
    }
  }
  return [...keySet]
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const listColumns = computed<DataTableColumns<DossierSearchResult>>(() => {
  const cols: DataTableColumns<DossierSearchResult> = []
  if (!filterEntityType.value) {
    cols.push({ title: t('common.entityType'), key: 'dossier.entityType', render: (r) => r.dossier.entityType })
  }
  cols.push({ title: t('common.entityId'), key: 'dossier.entityId', render: (r) => r.dossier.entityId })
  if (filterEntityType.value && entityStore.list.length > 0) {
    for (const key of extractDataKeys(entityStore.list)) {
      cols.push({ title: key, key: `data.${key}`, render: (r) => formatCellValue(r.data[key]), ellipsis: { tooltip: true } })
    }
  }
  cols.push(
    { title: t('entities.lifecycle'), key: 'dossier.lifecycle', width: 110, render: (r) => h(NTag, { type: lifecycleTagType[r.dossier.lifecycle] ?? 'default', size: 'small' }, () => r.dossier.lifecycle) },
    { title: t('common.version'), key: 'dossier.currentVersion', render: (r) => String(r.dossier.currentVersion), width: 80 },
    { title: t('common.updated'), key: 'dossier.updatedAt', render: (r) => formatDate(r.dossier.updatedAt), width: 180 },
  )
  return cols
})

function handleRowClick(row: DossierSearchResult) {
  router.push(`/entities/${row.dossier.id}`)
}

// --- Network view ---

const TYPE_COLORS: Record<string, string> = { order: '#5470c6', customer: '#91cc75' }

const chartOption = computed(() => {
  const net = networkStore.network
  if (!net || !net.nodes.length) return {}
  const types = [...new Set(net.nodes.map(n => n.entityType))]
  const categories = types.map(t => ({ name: t }))
  const typeIndex = new Map(types.map((t, i) => [t, i]))
  const nodes = net.nodes.map(n => ({
    id: n.id, name: n.entityId, symbolSize: 40,
    category: typeIndex.get(n.entityType) ?? 0,
    itemStyle: { color: TYPE_COLORS[n.entityType] ?? '#999' },
    label: { show: true, fontSize: 11 },
    entityType: n.entityType, lifecycle: n.lifecycle,
  }))
  const edges = net.edges.map(e => ({
    source: e.source, target: e.target,
    label: { show: showEdgeLabels.value, formatter: e.relation, fontSize: 9 },
    lineStyle: { type: e.relation === 'process' ? ('dashed' as const) : ('solid' as const), curveness: 0.1 },
  }))
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        if (p.dataType === 'node') return `<b>${p.name}</b><br/>Type: ${p.data.entityType}<br/>Lifecycle: ${p.data.lifecycle}`
        if (p.dataType === 'edge') return `${p.data.label?.formatter ?? ''}`
        return ''
      },
    },
    legend: { data: types, top: 10 },
    series: [{
      type: 'graph', layout: 'force', roam: true, draggable: true,
      force: { repulsion: 250, edgeLength: 120 },
      edgeSymbol: ['none', 'arrow'], edgeSymbolSize: 8,
      categories, data: nodes, links: edges,
      emphasis: { focus: 'adjacency' },
      lineStyle: { color: '#aaa', width: 1.5 },
    }],
  }
})

function handleChartClick(params: any) {
  if (params.dataType === 'node') router.push(`/entities/${params.data.id}`)
}

// --- Data loading ---

let networkUnsub: (() => void) | null = null

function fetchListData() {
  const filter: Record<string, string | undefined> = {}
  if (filterEntityType.value) filter.entityType = filterEntityType.value
  if (filterLifecycle.value) filter.lifecycle = filterLifecycle.value
  entityStore.fetchList(filter)
}

function startNetwork() {
  networkUnsub?.()
  networkUnsub = networkStore.subscribe(filterEntityType.value ?? undefined)
}

function syncData() {
  if (viewMode.value === 'list') {
    networkUnsub?.(); networkUnsub = null
    fetchListData()
  } else {
    startNetwork()
  }
}

onMounted(() => {
  serviceStore.fetch()
  syncData()
})
onUnmounted(() => { networkUnsub?.() })

watch(viewMode, () => syncData())
watch([filterEntityType, filterLifecycle], () => {
  if (viewMode.value === 'list') fetchListData()
  else startNetwork()
})
</script>

<template>
  <div>
    <!-- Header: view toggle + filters -->
    <div style="display: flex; gap: 12px; margin-bottom: 16px; align-items: center; flex-wrap: wrap">
      <NRadioGroup v-model:value="viewMode" size="small">
        <NRadioButton value="list">{{ t('entities.listView') }}</NRadioButton>
        <NRadioButton value="network">{{ t('entities.networkView') }}</NRadioButton>
      </NRadioGroup>

      <NSelect
        v-model:value="filterEntityType"
        :options="entityTypeOptions()"
        :placeholder="t('entities.allEntityTypes')"
        clearable
        style="width: 200px"
      />
      <NSelect
        v-if="viewMode === 'list'"
        v-model:value="filterLifecycle"
        :options="lifecycleOptions"
        :placeholder="t('entities.allLifecycles')"
        clearable
        style="width: 160px"
      />
      <span v-if="viewMode === 'network'" style="margin-left: auto; display: flex; align-items: center; gap: 6px">
        <span style="font-size: 13px">{{ t('entities.edgeLabels') }}</span>
        <NSwitch v-model:value="showEdgeLabels" />
      </span>
    </div>

    <!-- List View -->
    <template v-if="viewMode === 'list'">
      <NSpin :show="entityStore.loading">
        <NDataTable
          :columns="listColumns"
          :data="entityStore.list"
          :bordered="false"
          :row-props="(row: DossierSearchResult) => ({ style: 'cursor: pointer', onClick: () => handleRowClick(row) })"
        />
      </NSpin>
    </template>

    <!-- Network View -->
    <template v-if="viewMode === 'network'">
      <NSpin :show="networkStore.loading && !networkStore.network">
        <NCard>
          <VChart
            :option="chartOption"
            style="height: 600px"
            autoresize
            @click="handleChartClick"
          />
        </NCard>
      </NSpin>
    </template>
  </div>
</template>
