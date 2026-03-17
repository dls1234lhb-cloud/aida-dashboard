<script setup lang="ts">
import { ref, onMounted, onUnmounted, h, computed } from 'vue'
import { NDataTable, NTag, NSpin, NButton, NModal, NSpace, NEmpty, NCard, NStatistic, NGrid, NGi, NAlert, NDescriptions, NDescriptionsItem, NPopconfirm } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import { useManagementStore } from '../stores'
import { formatDate } from '../utils'
import { useI18n } from 'vue-i18n'
import type { ManagementConstraint, ManagementViolation, ManagementApproval } from '../api'

const { t } = useI18n()
const store = useManagementStore()
let unsub: (() => void) | null = null

onMounted(() => { unsub = store.subscribe() })
onUnmounted(() => { unsub?.() })

// --- Circuit Breaker ---

const cbStateType = computed<'default' | 'success' | 'warning' | 'error' | 'info'>(() => {
  const s = store.status?.circuitBreaker.state
  if (s === 'NORMAL') return 'success'
  if (s === 'WARNING') return 'warning'
  if (s === 'RESTRICTED' || s === 'DISCONNECTED') return 'error'
  return 'default'
})

// --- Approval decision modal ---

const showDecisionModal = ref(false)
const selectedApproval = ref<ManagementApproval | null>(null)
const executionResult = ref<Record<string, unknown> | null>(null)
const showResultModal = ref(false)

function openDecision(row: ManagementApproval) {
  selectedApproval.value = row
  showDecisionModal.value = true
}

async function submitDecision(decision: 'APPROVED' | 'REJECTED') {
  if (!selectedApproval.value) return
  const result = await store.decideApproval(selectedApproval.value.id, decision)
  showDecisionModal.value = false
  selectedApproval.value = null

  if (decision === 'APPROVED' && result.executionResult) {
    executionResult.value = result.executionResult
    showResultModal.value = true
  }
}

// --- Constraint columns ---

const constraintColumns = computed<DataTableColumns<ManagementConstraint>>(() => [
  { title: t('common.id'), key: 'id', width: 180 },
  { title: t('mgmt.policy'), key: 'policyId', width: 140 },
  { title: t('common.label'), key: 'label', ellipsis: { tooltip: true } },
  {
    title: t('mgmt.severity'), key: 'severity', width: 100,
    render: (r) => {
      const type = r.severity === 'CRITICAL' ? 'error' : r.severity === 'HIGH' ? 'warning' : 'info'
      return h(NTag, { type, size: 'small' }, () => r.severity)
    },
  },
  {
    title: t('mgmt.onViolation'), key: 'onViolation', width: 160,
    render: (r) => h(NTag, { type: r.onViolation === 'BLOCK' ? 'error' : 'warning', size: 'small' }, () => r.onViolation),
  },
  { title: t('mgmt.condition'), key: 'condition', width: 200, ellipsis: { tooltip: true } },
  {
    title: t('mgmt.scope'), key: 'scope', width: 200,
    render: (r) => {
      const parts: string[] = []
      parts.push(r.scope.tools.join(', '))
      if (r.scope.entityTypes?.length) parts.push(`entity: ${r.scope.entityTypes.join(', ')}`)
      if (r.scope.dataFields?.length) parts.push(`fields: ${r.scope.dataFields.join(', ')}`)
      return parts.join(' | ')
    },
  },
])

// --- Violation columns ---

const violationColumns = computed<DataTableColumns<ManagementViolation>>(() => [
  {
    title: t('mgmt.severity'), key: 'severity', width: 100,
    render: (r) => {
      const type = r.severity === 'CRITICAL' ? 'error' : r.severity === 'HIGH' ? 'warning' : 'info'
      return h(NTag, { type, size: 'small' }, () => r.severity)
    },
  },
  { title: t('common.constraint'), key: 'constraintId', width: 180 },
  { title: t('common.tool'), key: 'tool', width: 160 },
  { title: t('common.entity'), key: 'entity', width: 160, render: (r) => r.entityType && r.entityId ? `${r.entityType}/${r.entityId}` : '-' },
  { title: t('common.message'), key: 'message', ellipsis: { tooltip: true } },
  {
    title: t('mgmt.verdict'), key: 'verdict', width: 140,
    render: (r) => {
      if (!r.verdict) return '-'
      const type = r.verdict === 'BLOCK' ? 'error' : 'warning'
      return h(NTag, { type, size: 'small' }, () => r.verdict)
    },
  },
  { title: t('common.time'), key: 'createdAt', width: 180, render: (r) => formatDate(r.createdAt) },
])

// --- Approval columns ---

const approvalColumns = computed<DataTableColumns<ManagementApproval>>(() => [
  {
    title: t('common.status'), key: 'status', width: 100,
    render: (r) => {
      const type = r.status === 'PENDING' ? 'warning' : r.status === 'APPROVED' ? 'success' : 'error'
      return h(NTag, { type, size: 'small' }, () => r.status)
    },
  },
  { title: t('common.constraint'), key: 'constraintId', width: 180 },
  { title: t('common.tool'), key: 'tool', width: 160 },
  { title: t('common.entity'), key: 'entity', width: 160, render: (r) => r.entityType && r.entityId ? `${r.entityType}/${r.entityId}` : '-' },
  { title: t('common.message'), key: 'message', ellipsis: { tooltip: true } },
  { title: t('common.created'), key: 'createdAt', width: 170, render: (r) => formatDate(r.createdAt) },
  { title: t('mgmt.expires'), key: 'expiresAt', width: 170, render: (r) => formatDate(r.expiresAt) },
  {
    title: t('common.action'), key: 'action', width: 100,
    render: (r) => {
      if (r.status !== 'PENDING') return r.approvedBy ?? '-'
      return h(NButton, { size: 'small', type: 'primary', onClick: () => openDecision(r) }, () => t('common.decide'))
    },
  },
])
</script>

<template>
  <div>
    <h2 style="margin-top: 0">{{ t('mgmt.title') }}</h2>

    <NSpin :show="store.loading">
      <!-- Panel 1: Circuit Breaker -->
      <NCard :title="t('mgmt.circuitBreaker')" size="small" style="margin-bottom: 16px">
        <NGrid :cols="4" :x-gap="16">
          <NGi>
            <NStatistic :label="t('common.state')">
              <NTag :type="cbStateType" size="large">
                {{ store.status?.circuitBreaker.state ?? 'UNKNOWN' }}
              </NTag>
            </NStatistic>
          </NGi>
          <NGi>
            <NStatistic :label="t('mgmt.activeConstraints')" :value="store.status?.constraintCount ?? 0" />
          </NGi>
          <NGi>
            <NStatistic :label="t('mgmt.pendingApprovals')" :value="store.approvals.length" />
          </NGi>
          <NGi>
            <NStatistic :label="t('mgmt.lastStateChange')">
              <span style="font-size: 14px">{{ formatDate(store.status?.circuitBreaker.lastStateChange) }}</span>
            </NStatistic>
          </NGi>
        </NGrid>

        <NAlert
          v-if="store.status?.circuitBreaker.state === 'RESTRICTED' || store.status?.circuitBreaker.state === 'DISCONNECTED'"
          type="error"
          style="margin-top: 12px"
        >
          {{ store.status?.circuitBreaker.state === 'DISCONNECTED' ? t('mgmt.writeBlocked') : t('mgmt.writeRestricted') }}
          <NPopconfirm @positive-click="store.resetCircuitBreaker()">
            <template #trigger>
              <NButton size="small" type="warning" style="margin-left: 12px">{{ t('mgmt.resetToNormal') }}</NButton>
            </template>
            {{ t('mgmt.resetConfirm') }}
          </NPopconfirm>
        </NAlert>
      </NCard>

      <!-- Panel 2: Management Approvals -->
      <NCard :title="t('mgmt.managementApprovals')" size="small" style="margin-bottom: 16px">
        <NEmpty v-if="store.approvals.length === 0" :description="t('mgmt.noApprovals')" />
        <NDataTable
          v-else
          :columns="approvalColumns"
          :data="store.approvals"
          :bordered="false"
          :row-key="(r: ManagementApproval) => r.id"
          size="small"
          :max-height="300"
        />
      </NCard>

      <!-- Panel 3: Constraints -->
      <NCard :title="t('mgmt.constraints')" size="small" style="margin-bottom: 16px">
        <NEmpty v-if="store.constraints.length === 0" :description="t('mgmt.noConstraints')" />
        <NDataTable
          v-else
          :columns="constraintColumns"
          :data="store.constraints"
          :bordered="false"
          :row-key="(r: ManagementConstraint) => r.id"
          size="small"
          :max-height="300"
        />
      </NCard>

      <!-- Panel 4: Violation History -->
      <NCard :title="t('mgmt.violationHistory')" size="small">
        <NEmpty v-if="store.violations.length === 0" :description="t('mgmt.noViolations')" />
        <NDataTable
          v-else
          :columns="violationColumns"
          :data="store.violations"
          :bordered="false"
          :row-key="(r: ManagementViolation) => r.id"
          size="small"
          :max-height="400"
        />
      </NCard>
    </NSpin>

    <!-- Decision modal -->
    <NModal v-model:show="showDecisionModal" preset="card" :title="t('mgmt.approvalDecision')" style="width: 600px">
      <div v-if="selectedApproval">
        <NDescriptions bordered :column="1" size="small">
          <NDescriptionsItem :label="t('common.constraint')">{{ selectedApproval.constraintId }}</NDescriptionsItem>
          <NDescriptionsItem :label="t('common.tool')">{{ selectedApproval.tool }}</NDescriptionsItem>
          <NDescriptionsItem :label="t('common.entity')">
            {{ selectedApproval.entityType && selectedApproval.entityId
              ? `${selectedApproval.entityType}/${selectedApproval.entityId}`
              : '-' }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('common.message')">{{ selectedApproval.message }}</NDescriptionsItem>
          <NDescriptionsItem :label="t('mgmt.toolInput')">
            <pre style="margin: 0; font-size: 12px; white-space: pre-wrap">{{ JSON.stringify(selectedApproval.toolInput, null, 2) }}</pre>
          </NDescriptionsItem>
          <NDescriptionsItem :label="t('mgmt.expires')">{{ formatDate(selectedApproval.expiresAt) }}</NDescriptionsItem>
        </NDescriptions>

        <NSpace justify="end" style="margin-top: 16px">
          <NButton type="error" @click="submitDecision('REJECTED')">{{ t('common.reject') }}</NButton>
          <NButton type="success" @click="submitDecision('APPROVED')">{{ t('common.approve') }}</NButton>
        </NSpace>
      </div>
    </NModal>

    <!-- Execution result modal (shown after approval) -->
    <NModal v-model:show="showResultModal" preset="card" :title="t('mgmt.operationExecuted')" style="width: 500px">
      <NAlert v-if="executionResult?.success" type="success" style="margin-bottom: 12px">
        {{ t('mgmt.executionSuccess') }}
      </NAlert>
      <NAlert v-else type="error" style="margin-bottom: 12px">
        {{ t('mgmt.executionFailed') }}
      </NAlert>
      <pre style="font-size: 12px; white-space: pre-wrap; background: var(--bg-secondary); padding: 12px; border-radius: 4px">{{ JSON.stringify(executionResult, null, 2) }}</pre>
    </NModal>
  </div>
</template>
