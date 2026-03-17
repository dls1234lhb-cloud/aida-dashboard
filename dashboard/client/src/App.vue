<script setup lang="ts">
import { h, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { NLayout, NLayoutSider, NLayoutContent, NMenu, NMessageProvider, NConfigProvider, NSwitch, NIcon, NSpace } from 'naive-ui'
import { darkTheme, zhCN, dateZhCN, enUS, dateEnUS } from 'naive-ui'
import type { MenuOption, MenuDividerOption } from 'naive-ui'
import { GridOutline, ListOutline, PeopleOutline, GitNetworkOutline, AnalyticsOutline, DocumentTextOutline, TrophyOutline, ShieldCheckmarkOutline, MoonOutline, SunnyOutline } from '@vicons/ionicons5'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from './preferences'
import { sse } from './sse'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const prefs = usePreferencesStore()

// Sync i18n locale with preferences store
watch(() => prefs.locale, (v) => { locale.value = v }, { immediate: true })

onMounted(() => sse.connect())
onUnmounted(() => sse.disconnect())

// Update page title on locale change
watch(() => t('app.title'), (title) => { document.title = title }, { immediate: true })

function icon(comp: any) {
  return () => h(NIcon, null, { default: () => h(comp) })
}

const menuOptions = computed<(MenuOption | MenuDividerOption)[]>(() => [
  { label: t('menu.overview'), key: '/', icon: icon(GridOutline) },
  { label: t('menu.businessGoals'), key: '/business-goals', icon: icon(TrophyOutline) },
  { label: t('menu.management'), key: '/management', icon: icon(ShieldCheckmarkOutline) },
  { type: 'divider' },
  { label: t('menu.entities'), key: '/entities', icon: icon(PeopleOutline) },
  { label: t('menu.serviceDag'), key: '/dag', icon: icon(GitNetworkOutline) },
  { label: t('menu.processes'), key: '/processes', icon: icon(ListOutline) },
  { label: t('menu.workload'), key: '/workload', icon: icon(AnalyticsOutline) },
  { type: 'divider' },
  { label: t('menu.agentLog'), key: '/agent-log', icon: icon(DocumentTextOutline) },
])

const activeKey = computed(() => {
  const path = route.path
  if (path.startsWith('/processes')) return '/processes'
  if (path.startsWith('/entities')) return '/entities'
  if (path.startsWith('/dag')) return '/dag'
  if (path.startsWith('/workload')) return '/workload'
  if (path.startsWith('/agent-log')) return '/agent-log'
  if (path.startsWith('/business-goals')) return '/business-goals'
  if (path.startsWith('/management') || path.startsWith('/approvals')) return '/management'
  return '/'
})

function handleMenuUpdate(key: string) {
  router.push(key)
}

// Naive UI locale
const naiveLocale = computed(() => prefs.locale === 'zh' ? zhCN : enUS)
const naiveDateLocale = computed(() => prefs.locale === 'zh' ? dateZhCN : dateEnUS)

function toggleLocale() {
  prefs.setLocale(prefs.locale === 'zh' ? 'en' : 'zh')
}
</script>

<template>
  <NConfigProvider :theme="prefs.isDark ? darkTheme : null" :locale="naiveLocale" :date-locale="naiveDateLocale">
    <NMessageProvider>
      <NLayout has-sider style="height: 100vh">
        <NLayoutSider bordered :width="200" :collapsed-width="0">
          <div style="padding: 16px; font-weight: bold; font-size: 16px">{{ t('app.title') }}</div>
          <NMenu
            :options="menuOptions"
            :value="activeKey"
            @update:value="handleMenuUpdate"
          />
          <div class="sidebar-controls">
            <NSpace vertical :size="8">
              <div class="control-row">
                <NIcon :size="16" :component="prefs.isDark ? MoonOutline : SunnyOutline" />
                <NSwitch :value="prefs.isDark" size="small" @update:value="prefs.toggleTheme()" />
              </div>
              <div class="control-row">
                <span class="control-label">{{ prefs.locale === 'zh' ? '中' : 'EN' }}</span>
                <NSwitch :value="prefs.locale === 'en'" size="small" @update:value="toggleLocale" />
              </div>
            </NSpace>
          </div>
        </NLayoutSider>
        <NLayoutContent style="padding: 24px; overflow: auto">
          <RouterView />
        </NLayoutContent>
      </NLayout>
    </NMessageProvider>
  </NConfigProvider>
</template>

<style>
:root {
  --text-1: #333;
  --text-2: #666;
  --text-3: #999;
  --text-4: #bbb;
  --border-color: #e0e0e6;
  --border-light: #f0f0f0;
  --bg-secondary: #f5f5f5;
}
html.dark {
  --text-1: #ffffffd9;
  --text-2: #ffffffa6;
  --text-3: #ffffff73;
  --text-4: #ffffff4d;
  --border-color: #ffffff1f;
  --border-light: #ffffff0f;
  --bg-secondary: #ffffff12;
  background-color: #101014;
  color-scheme: dark;
}
body {
  margin: 0;
  background-color: inherit;
}
</style>

<style scoped>
.sidebar-controls {
  position: absolute;
  bottom: 16px;
  left: 0;
  right: 0;
  padding: 0 16px;
}
.control-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.control-label {
  font-size: 13px;
  font-weight: 500;
  min-width: 20px;
}
</style>
