<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useThemeStore } from '@/stores/theme'
import { useFlowData, type FlowEntry } from '@/composables/useFlowData'
import 'maplibre-gl/dist/maplibre-gl.css'

withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })

interface MapPoint {
  id: string
  ip: string
  latitude: number
  longitude: number
  bytes: number
  packets: number
  regions: string
  city: string
  code: string
  type: 'source' | 'destination'
}

const INITIAL_MAP_CONFIG = {
  center: [0, 20] as [number, number],
  zoom: 0, minZoom: 0, maxZoom: 8,
  scrollZoom: true, boxZoom: false, doubleClickZoom: false,
  touchZoomRotate: false, dragRotate: false, pitchWithRotate: false,
  renderWorldCopies: false,
}

const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  if (bytes < 1024) return `${bytes} B`
  let i = 0; let value = bytes
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++ }
  return `${value.toFixed(2)} ${units[i]}`
}

const TIME_RANGES = ['1min', '10min', '1hour']
const windowMap: Record<string, number> = { '1min': 60, '10min': 600, '1hour': 3600 }

const { t } = useI18n()
const themeStore = useThemeStore()
const isDark = computed(() => themeStore.isDark)

const isIPv6 = ref(false)
const direction = ref('ingress')
const trafficType = ref('source')
const timeRange = ref('1min')
const lastUpdateTime = ref<Date | null>(null)

const { flows, isPaused, setIsPaused } = useFlowData({
  direction: direction.value as 'ingress' | 'egress',
  windowSecs: windowMap[timeRange.value] || 60,
  intervalSecs: 5,
})

watch(() => flows.value, (f) => { if (f.length > 0) lastUpdateTime.value = new Date() })

const mapPoints = computed((): MapPoint[] => {
  const filtered = flows.value.filter((flow: FlowEntry) =>
    isIPv6.value ? (flow as any).ip_version === 6 : (flow as any).ip_version === 4,
  )
  const ipMap: Record<string, { bytes: number; packets: number; geo: any }> = {}
  filtered.forEach((flow: FlowEntry) => {
    const ipPort = trafficType.value === 'source'
      ? `${flow.src_ip}:${flow.src_port}`
      : `${flow.dst_ip}:${flow.dst_port}`
    if (!ipMap[ipPort]) ipMap[ipPort] = { bytes: 0, packets: 0, geo: (flow as any).geo || null }
    ipMap[ipPort].bytes += ((flow as any).fwd_bytes || 0) + ((flow as any).bwd_bytes || 0)
    ipMap[ipPort].packets += ((flow as any).fwd_packets || 0) + ((flow as any).bwd_packets || 0)
  })
  const points: MapPoint[] = []
  const seenLocations: Record<string, MapPoint> = {}
  Object.entries(ipMap).forEach(([ipPort, details]) => {
    if (!details.geo || details.geo.latitude === null || details.geo.longitude === null) return
    let ip = ipPort
    if (ipPort.includes('[') && ipPort.includes(']:')) ip = ipPort.split(']:')[0].replace('[', '') + ']'
    else if (ipPort.includes(':')) { const parts = ipPort.split(':'); ip = parts.slice(0, -1).join(':') }
    const locationKey = `${details.geo.latitude},${details.geo.longitude}`
    if (seenLocations[locationKey]) {
      const ep = seenLocations[locationKey]
      ep.bytes += details.bytes || 0; ep.packets += details.packets || 0
      if (!ep.ip.includes(ip)) ep.ip += `, ${ip}`
    } else {
      const newPoint: MapPoint = {
        id: ipPort, ip, latitude: details.geo.latitude, longitude: details.geo.longitude,
        bytes: details.bytes || 0, packets: details.packets || 0,
        regions: details.geo.country || 'Unknown', city: details.geo.city || 'Unknown',
        code: details.geo.country_code || 'Unknown', type: trafficType.value as 'source' | 'destination',
      }
      seenLocations[locationKey] = newPoint
      points.push(newPoint)
    }
  })
  return points
})

const stats = computed(() => {
  const totalBytes = mapPoints.value.reduce((sum, p) => sum + p.bytes, 0)
  const totalPackets = mapPoints.value.reduce((sum, p) => sum + p.packets, 0)
  const uniqueIPs = new Set<string>()
  mapPoints.value.forEach((p) => p.ip.split(',').map((i) => i.trim()).forEach((i) => uniqueIPs.add(i)))
  const uniqueRegions = new Set(mapPoints.value.map((p) => p.regions)).size
  return { totalBytes: formatBytes(totalBytes), totalPackets: totalPackets.toLocaleString(), uniqueIPs: uniqueIPs.size, uniqueRegions }
})

// --- MapLibre GL ---
const mapContainer = ref<HTMLDivElement | null>(null)
let mapInstance: any = null

async function initMap() {
  if (!mapContainer.value) return
  const maplibregl = await import('maplibre-gl')
  if (mapInstance) return
  mapInstance = new maplibregl.Map({
    container: mapContainer.value,
    style: isDark.value
      ? 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
      : 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    center: INITIAL_MAP_CONFIG.center, zoom: INITIAL_MAP_CONFIG.zoom,
    minZoom: INITIAL_MAP_CONFIG.minZoom, maxZoom: INITIAL_MAP_CONFIG.maxZoom,
    scrollZoom: INITIAL_MAP_CONFIG.scrollZoom, boxZoom: INITIAL_MAP_CONFIG.boxZoom,
    doubleClickZoom: INITIAL_MAP_CONFIG.doubleClickZoom,
    touchZoomRotate: INITIAL_MAP_CONFIG.touchZoomRotate,
    dragRotate: INITIAL_MAP_CONFIG.dragRotate, pitchWithRotate: INITIAL_MAP_CONFIG.pitchWithRotate,
    renderWorldCopies: INITIAL_MAP_CONFIG.renderWorldCopies,
  })
  mapInstance.on('load', () => {
    if (!mapInstance) return
    const style = mapInstance.getStyle()
    if (style && style.layers) {
      style.layers.forEach((layer: any) => {
        if (layer.type === 'symbol') mapInstance.setLayoutProperty(layer.id, 'visibility', 'none')
      })
    }
  })
}

async function updateMapLayers() {
  if (!mapInstance) return
  const maplibregl = await import('maplibre-gl')
  const updateLayers = () => {
    if (!mapInstance) return
    const geojsonData: any = {
      type: 'FeatureCollection',
      features: mapPoints.value.map((point) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [point.longitude, point.latitude] },
        properties: { ip: point.ip, regions: point.regions, code: point.code, city: point.city, bytes: point.bytes, packets: point.packets, type: point.type, traffic: formatBytes(point.bytes) },
      })),
    }
    if (mapInstance.getSource('traffic-points')) {
      (mapInstance.getSource('traffic-points') as any).setData(geojsonData)
      return
    }
    mapInstance.addSource('traffic-points', { type: 'geojson', data: geojsonData })
    mapInstance.addLayer({
      id: 'traffic-points-glow', type: 'circle', source: 'traffic-points',
      paint: { 'circle-color': ['match', ['get', 'type'], 'source', '#3B82F6', 'destination', '#EF4444', '#8B5CF6'], 'circle-radius': 16, 'circle-opacity': 0.3, 'circle-blur': 1 },
    })
    mapInstance.addLayer({
      id: 'traffic-points-layer', type: 'circle', source: 'traffic-points',
      paint: { 'circle-color': ['match', ['get', 'type'], 'source', '#3B82F6', 'destination', '#EF4444', '#8B5CF6'], 'circle-radius': 5, 'circle-opacity': 0.9, 'circle-blur': 0.2 },
    })
    mapInstance.on('mouseenter', 'traffic-points-layer', (e: any) => {
      const coords = e.features[0].geometry.coordinates.slice()
      const props = e.features[0].properties
      const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false })
        .setLngLat(coords)
        .setHTML(`<div style="padding:8px;font-family:sans-serif;"><strong style="font-size:14px;color:#1f2937;">${props.ip}</strong><br/><span style="color:#6b7280;font-size:12px;">Regions: ${props.regions}</span><br/><span style="color:#6b7280;font-size:12px;">Code: ${props.code}</span><br/><span style="color:#6b7280;font-size:12px;">City: ${props.city}</span><br/><span style="color:#6b7280;font-size:12px;">Traffic: ${props.traffic}</span><br/><span style="color:#6b7280;font-size:12px;">Packets: ${props.packets?.toLocaleString()}</span><br/><span style="color:#6b7280;font-size:12px;">Type: ${props.type}</span></div>`)
        .addTo(mapInstance)
      ;(mapInstance as any)._hoverPopup = popup
      mapInstance.getCanvas().style.cursor = 'pointer'
    })
    mapInstance.on('mouseleave', 'traffic-points-layer', () => {
      if ((mapInstance as any)._hoverPopup) { (mapInstance as any)._hoverPopup.remove(); (mapInstance as any)._hoverPopup = null }
      mapInstance.getCanvas().style.cursor = ''
    })
  }
  if (mapInstance.isStyleLoaded()) updateLayers()
  else mapInstance.once('load', updateLayers)
}

onMounted(async () => {
  await initMap()
})

onUnmounted(() => {
  if (mapInstance) { mapInstance.remove(); mapInstance = null }
})

watch(mapPoints, () => { updateMapLayers() }, { deep: true })

// Reinit map when theme changes
watch(isDark, async () => {
  if (mapInstance) { mapInstance.remove(); mapInstance = null }
  await initMap()
  updateMapLayers()
})

function handleRefresh() {
  lastUpdateTime.value = new Date()
}

</script>

<template>
  <div>
    <!-- Header (hidden when embedded in MapView) -->
    <div v-if="!embedded" class="mb-8">
      <h1 class="ng-page-title text-slate-900 dark:text-slate-100">{{ t('traffic_map.title') }}</h1>
      <p class="text-slate-500 dark:text-slate-400">{{ t('traffic_map.subtitle') }}</p>
    </div>

    <!-- Control Panel -->
    <div class="ng-card p-4 mb-6">
      <div class="flex flex-wrap items-center gap-4">
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('traffic_map.ip_version') }}</span>
          <div class="flex space-x-1">
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', !isIPv6 ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="isIPv6 = false">IPv4</button>
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', isIPv6 ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="isIPv6 = true">IPv6</button>
          </div>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('traffic_map.direction') }}</span>
          <div class="flex space-x-1">
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', direction === 'ingress' ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="direction = 'ingress'">Ingress</button>
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', direction === 'egress' ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="direction = 'egress'">Egress</button>
          </div>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('traffic_map.traffic_type') }}</span>
          <div class="flex space-x-1">
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', trafficType === 'source' ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="trafficType = 'source'">Source</button>
            <button :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', trafficType === 'destination' ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="trafficType = 'destination'">Destination</button>
          </div>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ t('traffic_map.time') }}</span>
          <div class="flex space-x-1">
            <button v-for="range in TIME_RANGES" :key="range" :class="['px-3 py-1 rounded-lg text-sm font-medium transition-colors', timeRange === range ? 'ng-btn ng-btn-primary' : isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200']" @click="timeRange = range">{{ range }}</button>
          </div>
        </div>
        <div class="flex items-center space-x-2 ml-auto">
          <button :class="['px-3 py-1 rounded-md text-sm font-medium transition-colors', isPaused ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200']" @click="setIsPaused(!isPaused)">
            <font-awesome-icon :icon="isPaused ? 'fa-solid fa-play' : 'fa-solid fa-pause'" class="mr-1" />
            {{ isPaused ? t('traffic_map.resume') : t('traffic_map.pause') }}
          </button>
          <button class="ng-btn ng-btn-primary px-3 py-1 rounded-md text-sm font-medium transition-colors" @click="handleRefresh">
            <font-awesome-icon icon="fa-solid fa-rotate" class="mr-1" /> Refresh
          </button>
          <div v-if="lastUpdateTime" class="text-xs text-slate-500">
            {{ t('traffic_map.last_update', { time: lastUpdateTime.toLocaleTimeString() }) }}
          </div>
        </div>
      </div>
    </div>

    <!-- Stats -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
      <div class="ng-card p-4">
        <p class="text-[11px] text-slate-500 mb-0.5">{{ t('traffic_map.total_traffic') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ stats.totalBytes }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] text-slate-500 mb-0.5">{{ t('traffic_map.total_packets') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ stats.totalPackets }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] text-slate-500 mb-0.5">{{ t('traffic_map.unique_ips') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ stats.uniqueIPs }}</p>
      </div>
      <div class="ng-card p-4">
        <p class="text-[11px] text-slate-500 mb-0.5">{{ t('traffic_map.regions') }}</p>
        <p class="ng-data text-base font-semibold text-slate-800 dark:text-slate-200">{{ stats.uniqueRegions }}</p>
      </div>
    </div>

    <!-- Map -->
    <div class="ng-card overflow-hidden">
      <div ref="mapContainer" class="w-full rounded-lg" style="min-height: 500px" />
    </div>
  </div>
</template>
