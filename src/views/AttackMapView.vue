<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useApi } from '@/composables/useApi'
import { urls } from '@/config'
import Skeleton from '@/components/Skeleton.vue'

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
import VChart from 'vue-echarts'
import * as echarts from 'echarts/core'
import { MapChart, ScatterChart } from 'echarts/charts'
import { GeoComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([MapChart, ScatterChart, GeoComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

const WORLD_GEOJSON_URL = 'https://cdn.jsdelivr.net/npm/echarts@4.9.0/map/json/world.json'

interface StatsSummary {
  total_flows?: number
  total_bytes?: number
  unique_ips?: number
  geo_stats?: Array<{ country: string; count: number }>
}

const COUNTRY_CENTROIDS: Record<string, [number, number]> = {
  'Afghanistan': [67.7, 33.9], 'Albania': [20.2, 41.2], 'Algeria': [3.0, 28.0],
  'Angola': [17.9, -11.2], 'Argentina': [-63.6, -38.4], 'Armenia': [45.0, 40.1],
  'Australia': [133.8, -25.3], 'Austria': [14.6, 47.5], 'Azerbaijan': [47.6, 40.1],
  'Bangladesh': [90.4, 23.7], 'Belarus': [27.9, 53.7], 'Belgium': [4.5, 50.5],
  'Bolivia': [-65.0, -16.3], 'Bosnia and Herzegovina': [17.7, 43.9],
  'Botswana': [24.7, -22.3], 'Brazil': [-51.9, -14.2], 'Bulgaria': [25.5, 42.7],
  'Burkina Faso': [-1.6, 12.4], 'Myanmar': [96.0, 19.8],
  'Burundi': [29.9, -3.4], 'Cambodia': [105.0, 12.6], 'Cameroon': [12.4, 7.4],
  'Canada': [-106.3, 56.1], 'Central African Republic': [21.0, 6.6],
  'Chad': [18.7, 15.5], 'Chile': [-71.5, -35.7], 'China': [104.2, 35.9],
  'Colombia': [-74.3, 4.6], 'Congo': [15.8, -0.2],
  'Democratic Republic of the Congo': [21.8, -4.0],
  'Costa Rica': [-84.0, 10.0], 'Croatia': [15.2, 45.1],
  'Cuba': [-77.8, 21.5], 'Cyprus': [33.4, 35.1], 'Czech Republic': [15.5, 49.8],
  'Czechia': [15.5, 49.8],
  'Denmark': [9.5, 56.3], 'Dominican Republic': [-70.2, 18.7],
  'Ecuador': [-78.2, -1.8], 'Egypt': [30.8, 26.8], 'El Salvador': [-88.9, 13.8],
  'Estonia': [25.0, 58.6], 'Ethiopia': [40.5, 9.1], 'Finland': [26.0, 61.9],
  'France': [2.2, 46.2], 'Gabon': [11.6, -0.8], 'Georgia': [43.4, 42.3],
  'Germany': [10.5, 51.2], 'Ghana': [-1.0, 7.9], 'Greece': [21.8, 39.1],
  'Guatemala': [-90.2, 15.8], 'Guinea': [-9.9, 9.9], 'Haiti': [-72.3, 18.9],
  'Honduras': [-86.2, 15.2], 'Hungary': [19.5, 47.2], 'Iceland': [-19.0, 65.0],
  'India': [78.9, 20.6], 'Indonesia': [114.0, -0.8], 'Iran': [53.7, 32.4],
  'Iraq': [43.7, 33.2], 'Ireland': [-8.2, 53.4], 'Israel': [34.9, 31.0],
  'Italy': [12.6, 41.9], 'Ivory Coast': [-5.5, 7.5], "Cote d'Ivoire": [-5.5, 7.5],
  'Jamaica': [-77.3, 18.1], 'Japan': [138.3, 36.2],
  'Jordan': [36.2, 30.6], 'Kazakhstan': [67.0, 48.0], 'Kenya': [37.9, -0.0],
  'Kuwait': [47.5, 29.3], 'Kyrgyzstan': [74.8, 41.2], 'Laos': [102.5, 19.9],
  'Latvia': [24.6, 56.9], 'Lebanon': [35.9, 33.9], 'Libya': [17.2, 26.3],
  'Lithuania': [24.0, 55.2], 'Luxembourg': [6.1, 49.8], 'Madagascar': [46.9, -18.8],
  'Malaysia': [101.9, 4.2], 'Mali': [-4.0, 17.6], 'Mauritania': [-10.9, 21.0],
  'Mexico': [-102.6, 23.6], 'Moldova': [28.4, 47.4], 'Mongolia': [103.8, 46.9],
  'Montenegro': [19.4, 42.7], 'Morocco': [-7.1, 31.8], 'Mozambique': [35.5, -18.7],
  'Namibia': [18.5, -22.6], 'Nepal': [84.1, 28.4], 'Netherlands': [5.3, 52.1],
  'New Zealand': [174.9, -40.9], 'Nicaragua': [-85.2, 12.9],
  'Niger': [8.1, 17.6], 'Nigeria': [8.7, 9.1], 'North Korea': [127.5, 40.3],
  'North Macedonia': [21.7, 41.5], 'Norway': [8.5, 60.5], 'Oman': [55.9, 21.5],
  'Pakistan': [69.3, 30.4], 'Panama': [-80.8, 8.5], 'Papua New Guinea': [143.9, -6.3],
  'Paraguay': [-58.4, -23.4], 'Peru': [-75.0, -9.2], 'Philippines': [122.0, 12.9],
  'Poland': [19.1, 51.9], 'Portugal': [-8.2, 39.4], 'Qatar': [51.2, 25.4],
  'Romania': [25.0, 45.9], 'Russia': [105.3, 61.5], 'Rwanda': [29.9, -1.9],
  'Saudi Arabia': [45.1, 23.9], 'Senegal': [-14.5, 14.5], 'Serbia': [21.0, 44.0],
  'Sierra Leone': [-11.8, 8.5], 'Singapore': [103.8, 1.4], 'Slovakia': [19.7, 48.7],
  'Slovenia': [15.0, 46.2], 'Somalia': [46.2, 5.2], 'South Africa': [22.9, -30.6],
  'South Korea': [128.0, 35.9], 'South Sudan': [31.3, 6.9], 'Spain': [-3.7, 40.5],
  'Sri Lanka': [80.8, 7.9], 'Sudan': [30.2, 12.9], 'Sweden': [18.6, 60.1],
  'Switzerland': [8.2, 46.8], 'Syria': [39.0, 35.0], 'Taiwan': [121.0, 23.7],
  'Tajikistan': [71.3, 38.9], 'Tanzania': [34.9, -6.4], 'Thailand': [100.5, 15.9],
  'Togo': [1.2, 8.6], 'Trinidad and Tobago': [-61.2, 10.7],
  'Tunisia': [9.5, 33.9], 'Turkey': [35.2, 39.0], 'Turkmenistan': [59.6, 38.97],
  'Uganda': [32.3, 1.4], 'Ukraine': [31.2, 48.4],
  'United Arab Emirates': [53.8, 23.4], 'United Kingdom': [-3.4, 55.4],
  'United States': [-95.7, 37.1], 'United States of America': [-95.7, 37.1],
  'Uruguay': [-55.8, -32.5], 'Uzbekistan': [64.6, 41.4],
  'Venezuela': [-66.6, 6.4], 'Vietnam': [108.3, 14.1],
  'Yemen': [48.5, 15.6], 'Zambia': [27.8, -13.1], 'Zimbabwe': [29.2, -19.0],
  'US': [-95.7, 37.1], 'USA': [-95.7, 37.1], 'UK': [-3.4, 55.4], 'GB': [-3.4, 55.4],
  'CN': [104.2, 35.9], 'RU': [105.3, 61.5], 'DE': [10.5, 51.2], 'FR': [2.2, 46.2],
  'JP': [138.3, 36.2], 'KR': [128.0, 35.9], 'BR': [-51.9, -14.2], 'IN': [78.9, 20.6],
  'AU': [133.8, -25.3], 'CA': [-106.3, 56.1], 'NL': [5.3, 52.1], 'SG': [103.8, 1.4],
  'HK': [114.2, 22.3], 'Hong Kong': [114.2, 22.3], 'TW': [121.0, 23.7], 'VN': [108.3, 14.1],
  'ID': [114.0, -0.8], 'TH': [100.5, 15.9], 'PH': [122.0, 12.9], 'MY': [101.9, 4.2],
  'MX': [-102.6, 23.6], 'AR': [-63.6, -38.4], 'CL': [-71.5, -35.7], 'CO': [-74.3, 4.6],
  'ZA': [22.9, -30.6], 'NG': [8.7, 9.1], 'EG': [30.8, 26.8], 'KE': [37.9, -0.0],
  'PL': [19.1, 51.9], 'UA': [31.2, 48.4], 'RO': [25.0, 45.9], 'CZ': [15.5, 49.8],
  'SE': [18.6, 60.1], 'NO': [8.5, 60.5], 'FI': [26.0, 61.9], 'DK': [9.5, 56.3],
  'IT': [12.6, 41.9], 'ES': [-3.7, 40.5], 'PT': [-8.2, 39.4], 'CH': [8.2, 46.8],
  'AT': [14.6, 47.5], 'BE': [4.5, 50.5], 'IE': [-8.2, 53.4], 'IL': [34.9, 31.0],
  'SA': [45.1, 23.9], 'AE': [53.8, 23.4], 'PK': [69.3, 30.4], 'BD': [90.4, 23.7],
  'IR': [53.7, 32.4], 'IQ': [43.7, 33.2], 'TR': [35.2, 39.0],
}

const { t } = useI18n()
const themeStore = useThemeStore()
const { get } = useApi()
const isDark = computed(() => themeStore.isDark)

const stats = ref<StatsSummary | null>(null)
const isLoading = ref(true)
const mapReady = ref(false)

onMounted(async () => {
  // Load stats
  isLoading.value = true
  try {
    stats.value = await get<StatsSummary>(urls.stats.summary)
  } catch { console.error('Failed to load stats') }
  finally { isLoading.value = false }

  // Register world map
  try {
    const resp = await fetch(WORLD_GEOJSON_URL)
    const geo = await resp.json()
    echarts.registerMap('world', geo as any)
    mapReady.value = true
  } catch { console.error('Failed to load world map data') }
})

const countryCountMap = computed(() => {
  const m = new Map<string, number>()
  if (!stats.value?.geo_stats) return m
  for (const { country, count } of stats.value.geo_stats) m.set(country, (m.get(country) || 0) + count)
  return m
})

const maxCount = computed(() => {
  let max = 0
  countryCountMap.value.forEach((v) => { if (v > max) max = v })
  return max
})

const mapOption = computed(() => {
  const mapData: Array<{ name: string; value: number }> = []
  const scatterData: Array<{ name: string; value: [number, number, number] }> = []
  countryCountMap.value.forEach((count, country) => {
    mapData.push({ name: country, value: count })
    const coords = COUNTRY_CENTROIDS[country]
    if (coords) scatterData.push({ name: country, value: [coords[0], coords[1], count] })
  })
  return {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item' as const,
      backgroundColor: isDark.value ? '#1e293b' : '#fff',
      borderColor: isDark.value ? '#334155' : '#e2e8f0',
      textStyle: { color: isDark.value ? '#e2e8f0' : '#1e293b', fontSize: 12 },
      formatter: (params: any) => {
        if (params.seriesType === 'scatter') return `<strong>${params.name}</strong><br/>Attacks: ${params.value[2]?.toLocaleString() ?? 0}`
        if (params.value !== undefined && params.value !== null) return `<strong>${params.name}</strong><br/>Attacks: ${Number(params.value).toLocaleString()}`
        return `<strong>${params.name}</strong><br/>Attacks: 0`
      },
    },
    visualMap: {
      min: 0, max: Math.max(maxCount.value, 1), left: 'left', top: 'bottom',
      text: [t('attack_map.high') || 'High', t('attack_map.low') || 'Low'],
      textStyle: { color: isDark.value ? '#94a3b8' : '#64748b', fontSize: 11 },
      calculable: true,
      inRange: { color: isDark.value ? ['#1e293b', '#1e3a5f', '#1d4ed8', '#dc2626'] : ['#eff6ff', '#93c5fd', '#3b82f6', '#dc2626'] },
    },
    geo: {
      map: 'world', roam: true, zoom: 1.2, scaleLimit: { min: 1, max: 8 },
      itemStyle: { areaColor: isDark.value ? '#1e293b' : '#f1f5f9', borderColor: isDark.value ? '#334155' : '#cbd5e1', borderWidth: 0.5 },
      emphasis: { itemStyle: { areaColor: isDark.value ? '#334155' : '#e2e8f0' }, label: { show: false } },
      label: { show: false },
    },
    series: [
      { type: 'map', map: 'world', geoIndex: 0, data: mapData },
      {
        type: 'scatter', coordinateSystem: 'geo', data: scatterData,
        symbolSize: (val: number[]) => { const count = val[2] || 0; const ratio = maxCount.value > 0 ? count / maxCount.value : 0; return Math.max(6, Math.min(30, 6 + ratio * 24)) },
        itemStyle: { color: '#ef4444', shadowBlur: 8, shadowColor: 'rgba(239,68,68,0.5)' },
        label: { show: false },
        emphasis: { label: { show: true, formatter: '{b}', fontSize: 11, color: isDark.value ? '#f1f5f9' : '#1e293b' } },
      },
    ],
  }
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="!embedded">
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('attack_map.title') }}</h1>
      <p class="ng-page-subtitle text-slate-500 dark:text-slate-500">{{ t('attack_map.subtitle') }}</p>
    </div>

    <template v-if="isLoading">
      <Skeleton type="stat-row" :count="3" />
      <div class="ng-card h-96 animate-pulse" />
    </template>

    <template v-else>
      <!-- Summary stats -->
      <div v-if="stats" class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="ng-card p-3">
          <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('attack_map.total_flows') }}</p>
          <p class="text-3xl font-bold text-slate-800 dark:text-slate-200 mt-1 tabular-nums">{{ stats.total_flows ?? 0 }}</p>
        </div>
        <div class="ng-card p-3">
          <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('attack_map.total_bytes') }}</p>
          <p class="text-3xl font-bold text-blue-500 mt-1 tabular-nums font-mono">{{ stats.total_bytes ?? 0 }}</p>
        </div>
        <div class="ng-card p-3">
          <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('attack_map.unique_ips') }}</p>
          <p class="text-3xl font-bold text-amber-500 mt-1 tabular-nums">{{ stats.unique_ips ?? 0 }}</p>
        </div>
      </div>

      <!-- World Map -->
      <div class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50 flex items-center gap-2">
          <font-awesome-icon icon="fa-solid fa-earth-americas" class="text-xs text-blue-500" />
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('attack_map.map_title') }}</h2>
        </div>
        <div class="h-[480px] w-full">
          <v-chart v-if="mapReady" :option="mapOption" autoresize style="width: 100%; height: 100%" />
          <div v-else class="flex items-center justify-center h-full">
            <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
          </div>
        </div>
      </div>

      <!-- Geo stats table -->
      <div v-if="stats?.geo_stats && stats.geo_stats.length > 0" class="ng-card">
        <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800/50">
          <h2 class="text-sm font-semibold text-slate-800 dark:text-slate-200">{{ t('attack_map.geo_breakdown') }}</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800/50">
                <th class="text-left px-4 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('attack_map.col_country') }}</th>
                <th class="text-left px-4 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider">{{ t('attack_map.col_count') }}</th>
                <th class="text-left px-4 py-2 text-[11px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-wider w-1/2"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, i) in stats.geo_stats" :key="i" class="border-b border-slate-200/50 dark:border-slate-700/50 hover:bg-blue-500/5">
                <td class="px-4 py-2 font-mono text-sm text-slate-800 dark:text-slate-200">{{ item.country }}</td>
                <td class="px-4 py-2 font-mono text-sm text-slate-600 dark:text-slate-300 tabular-nums">{{ item.count.toLocaleString() }}</td>
                <td class="px-4 py-2">
                  <div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                    <div class="bg-blue-500 h-2 rounded-full transition-all" :style="{ width: `${maxCount > 0 ? (item.count / maxCount) * 100 : 0}%` }" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
