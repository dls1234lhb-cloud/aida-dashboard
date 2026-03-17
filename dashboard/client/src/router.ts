import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./pages/OverviewPage.vue') },
    { path: '/processes', component: () => import('./pages/ProcessesPage.vue') },
    { path: '/processes/:id', component: () => import('./pages/ProcessDetailPage.vue') },
    { path: '/entities', component: () => import('./pages/EntitiesPage.vue') },
    { path: '/entities/:id', component: () => import('./pages/EntityDetailPage.vue') },
    { path: '/dag', component: () => import('./pages/ServiceDagPage.vue') },
    { path: '/workload', component: () => import('./pages/WorkloadPage.vue') },
    { path: '/agent-log', component: () => import('./pages/AgentLogPage.vue') },
    { path: '/business-goals', component: () => import('./pages/BusinessGoalsPage.vue') },
    { path: '/management', component: () => import('./pages/ManagementPage.vue') },
    // Backward compatibility redirects
    { path: '/kanban', redirect: '/processes' },
    { path: '/entity-network', redirect: '/entities' },
    { path: '/approvals', redirect: '/management' },
  ],
})
