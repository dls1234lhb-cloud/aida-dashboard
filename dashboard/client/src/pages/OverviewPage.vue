<script setup lang="ts">
import { onMounted, onUnmounted, computed, ref, watch } from 'vue'
import { NGrid, NGi, NCard, NStatistic, NDataTable, NTag, NSpin, NRadioGroup, NRadioButton, NAlert, NSpace, NProgress, NEmpty, NBadge } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import { useOverviewStore, useAlertStore, useManagementStore, useBusinessGoalsStore } from '../stores'
import { formatDate } from '../utils'
import { useI18n } from 'vue-i18n'
import type { RecentChange } from '../api'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent])

const { t } = useI18n()
const store = useOverviewStore()
const alertStore = useAlertStore()
const mgmtStore = useManagementStore()
const goalsStore = useBusinessGoalsStore()
const interval = ref<'hour' | 'day' | 'week'>('day')

let unsubs: Array<(() => void) | null> = []
onMounted(() => {
  unsubs.push(store.subscribe())
  unsubs.push(alertStore.subscribe())
  unsubs.push(mgmtStore.subscribe())
  unsubs.push(goalsStore.subscribe())
  store.fetchTimeSeries(interval.value)
})
onUnmounted(() => { unsubs.forEach(u => u?.()) })

function alertType(severity: string): 'error' | 'warning' | 'info' {
  if (severity === 'critical') return 'error'
  if (severity === 'warning') return 'warning'
  return 'info'
}

watch(interval, () => store.fetchTimeSeries(interval.value))

const changeCols = computed<DataTableColumns<RecentChange>>(() => [
  { title: t('common.entityType'), key: 'dossier.entityType', render: (r) => r.dossier.entityType },
  { title: t('common.entityId'), key: 'dossier.entityId', render: (r) => r.dossier.entityId },
  { title: t('common.version'), key: 'version', width: 80 },
  { title: t('overview.committedBy'), key: 'committedBy', render: (r) => r.committedBy ?? '-' },
  { title: t('common.time'), key: 'versionCreatedAt', render: (r) => formatDate(r.versionCreatedAt), width: 180 },
])

const byStateEntries = computed(() => Object.entries(store.data?.processes.byState ?? {}))
const byTypeEntries = computed(() => Object.entries(store.data?.entities.byType ?? {}))

// Circuit breaker display
const cbState = computed(() => mgmtStore.status?.circuitBreaker?.state ?? 'NORMAL')
const cbTagType = computed(() => {
  const s = cbState.value
  if (s === 'DISCONNECTED') return 'error'
  if (s === 'RESTRICTED') return 'error'
  if (s === 'WARNING') return 'warning'
  return 'success'
})

// Active tasks (OPEN + IN_PROGRESS)
const activeTasks = computed(() => {
  const byState = store.data?.processes.byState ?? {}
  return (byState['OPEN'] ?? 0) + (byState['IN_PROGRESS'] ?? 0) + (byState['BLOCKED'] ?? 0)
})

const chartOption = computed(() => {
  const ts = store.timeseries
  const created = ts.created ?? []
  const completed = ts.completed ?? []
  const errors = ts.errors ?? []
  const allBuckets = [...new Set([...created, ...completed, ...errors].map(p => p.bucket))].sort()

  function toMap(arr: { bucket: string; count: number }[]) {
    const m = new Map<string, number>()
    for (const p of arr) m.set(p.bucket, p.count)
    return m
  }
  const cMap = toMap(created), dMap = toMap(completed), eMap = toMap(errors)

  return {
    tooltip: { trigger: 'axis' as const },
    legend: { data: [t('overview.chartCreated'), t('overview.chartCompleted'), t('overview.chartErrors')] },
    grid: { left: 40, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category' as const, data: allBuckets },
    yAxis: { type: 'value' as const, minInterval: 1 },
    series: [
      { name: t('overview.chartCreated'), type: 'line' as const, data: allBuckets.map(b => cMap.get(b) ?? 0), smooth: true },
      { name: t('overview.chartCompleted'), type: 'line' as const, data: allBuckets.map(b => dMap.get(b) ?? 0), smooth: true },
      { name: t('overview.chartErrors'), type: 'line' as const, data: allBuckets.map(b => eMap.get(b) ?? 0), smooth: true, itemStyle: { color: '#e88080' } },
    ],
  }
})
</script>

<template>
  <NSpin :show="store.loading && !store.data">
    <template v-if="store.data">
      <!-- Alerts -->
      <NSpace v-if="alertStore.alerts.length > 0" vertical style="margin-bottom: 16px">
        <NAlert
          v-for="alert in alertStore.alerts"
          :key="alert.id"
          :type="alertType(alert.severity)"
          :title="alert.type === 'baseline' ? t('overview.baselineAnomaly') : t('overview.thresholdAlert')"
          style="margin-bottom: 4px"
        >
          {{ alert.message }}
        </NAlert>
      </NSpace>

      <!-- Three Panels: Current State / Goals / Next Steps -->
      <NGrid :x-gap="16" :y-gap="16" :cols="3" style="margin-bottom: 24px">
        <!-- Panel 1: Current State -->
        <NGi>
          <NCard :title="t('overview.currentState')">
            <div style="display: flex; gap: 16px; margin-bottom: 12px">
              <NStatistic :label="t('overview.entities')" :value="store.data.entities.totalCount" />
              <NStatistic :label="t('overview.activeTasks')" :value="activeTasks" />
              <NStatistic :label="t('overview.errors')" :value="store.data.processes.errorCount" />
            </div>
            <div style="margin-bottom: 8px">
              <NTag v-for="[type, count] in byTypeEntries" :key="type" size="small" style="margin: 2px">
                {{ type }}: {{ count }}
              </NTag>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--border-color)">
              <span style="font-size: 12px; color: var(--text-2)">{{ t('overview.management') }}</span>
              <NTag :type="cbTagType" size="small">{{ cbState }}</NTag>
              <span v-if="mgmtStore.status?.constraintCount" style="font-size: 12px; color: var(--text-3)">
                {{ t('overview.constraintCount', { n: mgmtStore.status.constraintCount }) }}
              </span>
              <NBadge v-if="(mgmtStore.status?.recentViolations?.length ?? 0) > 0"
                :value="mgmtStore.status?.recentViolations?.length"
                :max="9"
                type="warning"
                style="margin-left: auto"
              />
            </div>
          </NCard>
        </NGi>

        <!-- Panel 2: Goals -->
        <NGi>
          <NCard :title="t('overview.goals')">
            <template v-if="goalsStore.goals.length > 0">
              <div v-for="goal in goalsStore.goals" :key="goal.planId" style="margin-bottom: 12px">
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px">
                  <span style="font-weight: 500; font-size: 13px">{{ goal.name }}</span>
                  <span style="font-size: 12px; color: var(--text-3)">{{ goal.processStats.completionRate }}%</span>
                </div>
                <NProgress
                  type="line"
                  :percentage="goal.processStats.completionRate"
                  :height="8"
                  :show-indicator="false"
                  :color="goal.processStats.completionRate >= 100 ? '#18a058' : '#2080f0'"
                />
                <div style="font-size: 11px; color: var(--text-3); margin-top: 2px">
                  {{ goal.items.filter(i => i.status === 'done' || i.status === 'completed').length }}/{{ goal.items.length }} {{ t('overview.items') }}
                  <span v-if="goal.periodicItems.length > 0"> · {{ goal.periodicItems.length }} {{ t('overview.recurring') }}</span>
                </div>
              </div>
            </template>
            <NEmpty v-else :description="t('overview.noActionPlans')" size="small" />
          </NCard>
        </NGi>

        <!-- Panel 3: Next Steps -->
        <NGi>
          <NCard :title="t('overview.nextSteps')">
            <!-- Pending tasks -->
            <div v-if="byStateEntries.length > 0" style="margin-bottom: 8px">
              <div style="font-size: 12px; color: var(--text-2); margin-bottom: 4px">{{ t('overview.taskQueue') }}</div>
              <div style="display: flex; gap: 8px; flex-wrap: wrap">
                <NTag v-for="[state, count] in byStateEntries" :key="state" size="small"
                  :type="state === 'FAILED' ? 'error' : state === 'BLOCKED' ? 'warning' : state === 'COMPLETED' ? 'success' : 'default'">
                  {{ state }}: {{ count }}
                </NTag>
              </div>
            </div>
            <!-- Pending management approvals -->
            <div v-if="mgmtStore.approvals.length > 0" style="margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--border-color)">
              <div style="font-size: 12px; color: var(--text-2); margin-bottom: 4px">
                {{ t('overview.pendingApprovals') }}
                <NBadge :value="mgmtStore.approvals.length" :max="9" type="warning" style="margin-left: 4px" />
              </div>
              <div v-for="item in mgmtStore.approvals.slice(0, 3)" :key="item.id"
                style="font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--border-light)">
                {{ item.message }}
              </div>
              <div v-if="mgmtStore.approvals.length > 3" style="font-size: 11px; color: var(--text-3); margin-top: 4px">
                {{ t('overview.more', { n: mgmtStore.approvals.length - 3 }) }}
              </div>
            </div>
            <!-- Management violations -->
            <div v-if="(mgmtStore.status?.recentViolations?.length ?? 0) > 0" style="margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--border-color)">
              <div style="font-size: 12px; color: var(--text-2); margin-bottom: 4px">{{ t('overview.recentViolations') }}</div>
              <div v-for="v in mgmtStore.status?.recentViolations?.slice(0, 3)" :key="v.id"
                style="font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--border-light)">
                <NTag :type="v.severity === 'CRITICAL' ? 'error' : v.severity === 'HIGH' ? 'warning' : 'default'" size="tiny" style="margin-right: 4px">
                  {{ v.severity }}
                </NTag>
                {{ v.message }}
              </div>
            </div>
            <NEmpty v-if="activeTasks === 0 && mgmtStore.approvals.length === 0 && (mgmtStore.status?.recentViolations?.length ?? 0) === 0"
              :description="t('overview.allClear')" size="small" />
          </NCard>
        </NGi>
      </NGrid>

      <!-- Activity Chart -->
      <NCard :title="t('overview.processActivity')" style="margin-bottom: 24px">
        <template #header-extra>
          <NRadioGroup v-model:value="interval" size="small">
            <NRadioButton value="hour">{{ t('overview.hour') }}</NRadioButton>
            <NRadioButton value="day">{{ t('overview.day') }}</NRadioButton>
            <NRadioButton value="week">{{ t('overview.week') }}</NRadioButton>
          </NRadioGroup>
        </template>
        <VChart :option="chartOption" style="height: 300px" autoresize />
      </NCard>

      <!-- Recent Changes -->
      <NCard :title="t('overview.recentChanges')">
        <NDataTable
          :columns="changeCols"
          :data="store.data.entities.recentChanges"
          :bordered="false"
          size="small"
        />
      </NCard>
    </template>
  </NSpin>
</template>
