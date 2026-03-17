<script setup lang="ts">
import { onMounted, onUnmounted, h, computed } from 'vue'
import { NCard, NProgress, NTag, NDataTable, NSpin, NEmpty } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { useBusinessGoalsStore } from '../stores'
import { formatDate } from '../utils'
import { useI18n } from 'vue-i18n'
import type { BusinessGoalItem, PeriodicItem } from '../api'

const { t } = useI18n()
const store = useBusinessGoalsStore()
let unsub: (() => void) | null = null

onMounted(() => { unsub = store.subscribe() })
onUnmounted(() => { unsub?.() })

const itemColumns = computed<DataTableColumns<BusinessGoalItem>>(() => [
  { title: t('businessGoals.item'), key: 'name' },
  {
    title: t('common.status'), key: 'status', width: 120,
    render: (r) => {
      const typeMap: Record<string, 'default' | 'success' | 'warning' | 'error' | 'info'> = {
        pending: 'default', 'in-progress': 'info', done: 'success', completed: 'success', overdue: 'error',
      }
      return h(NTag, { type: typeMap[r.status] ?? 'default', size: 'small' }, () => r.status)
    },
  },
  { title: t('businessGoals.due'), key: 'dueDate', width: 160, render: (r) => r.dueDate ? formatDate(r.dueDate) : '-' },
  { title: t('common.priority'), key: 'priority', width: 100, render: (r) => r.priority ?? '-' },
])

const periodicColumns = computed<DataTableColumns<PeriodicItem>>(() => [
  { title: t('businessGoals.item'), key: 'name' },
  { title: t('businessGoals.schedule'), key: 'cron', width: 140, render: (r) => r.cron ?? '-' },
  { title: t('businessGoals.lastRun'), key: 'lastRun', width: 160, render: (r) => r.lastRun ? formatDate(r.lastRun) : '-' },
])
</script>

<template>
  <div>
    <h2 style="margin-top: 0">{{ t('businessGoals.title') }}</h2>

    <NSpin :show="store.loading">
      <NEmpty v-if="store.goals.length === 0 && !store.loading" :description="t('businessGoals.noActionPlans')" />

      <div style="display: flex; flex-direction: column; gap: 16px">
        <NCard v-for="goal in store.goals" :key="goal.planId" :title="String(goal.name)" size="small">
          <template #header-extra>
            <span style="color: var(--text-3); font-size: 12px">{{ t('businessGoals.updated') }} {{ formatDate(goal.updatedAt) }}</span>
          </template>

          <p v-if="goal.description" style="margin-top: 0; color: var(--text-2)">{{ goal.description }}</p>

          <!-- Progress bar -->
          <div style="margin-bottom: 16px">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px">
              <span>{{ t('businessGoals.completion') }}</span>
              <span>{{ goal.processStats.completionRate }}% ({{ goal.processStats.byState['COMPLETED'] ?? 0 }}/{{ goal.processStats.total }})</span>
            </div>
            <NProgress
              type="line"
              :percentage="goal.processStats.completionRate"
              :status="goal.processStats.completionRate === 100 ? 'success' : 'default'"
            />
          </div>

          <!-- State breakdown -->
          <div v-if="goal.processStats.total > 0" style="display: flex; gap: 8px; margin-bottom: 16px">
            <NTag v-for="(count, state) in goal.processStats.byState" :key="state" size="small">
              {{ state }}: {{ count }}
            </NTag>
          </div>

          <!-- One-off items -->
          <div v-if="goal.items.length > 0">
            <h4 style="margin: 8px 0">{{ t('businessGoals.items') }}</h4>
            <NDataTable :columns="itemColumns" :data="goal.items" :bordered="false" size="small" />
          </div>

          <!-- Periodic items -->
          <div v-if="goal.periodicItems.length > 0">
            <h4 style="margin: 8px 0">{{ t('businessGoals.recurringTasks') }}</h4>
            <NDataTable :columns="periodicColumns" :data="goal.periodicItems" :bordered="false" size="small" />
          </div>
        </NCard>
      </div>
    </NSpin>
  </div>
</template>
