import React, { useContext, useState, useEffect, useCallback, useRef } from 'react'
import Head from 'next/head'
import { motion } from 'framer-motion'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
    faNetworkWired,
    faGlobe,
    faArrowUp,
    faArrowDown,
    faServer,
    faChartLine,
    faPause,
    faPlay,
    faClock,
    faShieldAlt
} from '@fortawesome/free-solid-svg-icons'
import { WebsocketContext } from '../providers/WebSocketProvider'
import Layout from '../components/Layout'
import LoadingSpinner from '../components/LoadingSpinner'
import { } from 'rxjs'
import ReactEcharts from 'echarts-for-react'
import * as echarts from 'echarts'
import {
    TrendData,
    TrendDataPoint,
    TrafficData,
    UpdateControlProps,
    EChartsComponentProps
} from '../types/DashboardTypes'
import { AlertLog } from '../types/AIDetectionTypes'
import { useTheme } from "../providers/ThemeProvider"
import { useTranslation } from 'react-i18next'

// 更新频率選項 (毫秒)
const UPDATE_INTERVALS = [
    { label: "immediate", value: 0 },
    { label: "0.5s", value: 500 },
    { label: "1s", value: 1000 },
    { label: "2s", value: 2000 },
    { label: "3s", value: 3000 },
    { label: "5s", value: 5000 },
    { label: "10s", value: 10000 }
];

// 智能格式化位元組大小（返回数值和单位）
const formatBytesWithUnit = (bytes: number): {value: number, unit: string} => {
    const units = ["B", "KB", "MB", "GB", "TB"]
    if (bytes < 1024) return {value: bytes, unit: "B"}

    let i = 0
    let value = bytes

    while (value >= 1024 && i < units.length - 1) {
        value /= 1024
        i++
    }

    return {value: parseFloat(value.toFixed(2)), unit: units[i]}
}

// 格式化位元組大小（用于显示）
const formatBytes = (bytes: number): string => {
    const {value, unit} = formatBytesWithUnit(bytes)
    return `${value} ${unit}`
}

// 获取最适合的图表单位（更保守的切换策略）
const getBestChartUnit = (dataArray: TrendDataPoint[]): {unit: string, divisor: number} => {
    if (dataArray.length === 0) return {unit: "B", divisor: 1}

    // 找到数组中的最大值（原始字节）
    const maxBytes = Math.max(...dataArray.map(point => point.value))

    // 更保守的单位切换策略
    if (maxBytes < 10 * 1024) { // 小于 10KB 使用 B
        return {unit: "B", divisor: 1}
    } else if (maxBytes < 10 * 1024 * 1024) { // 小于 10MB 使用 KB
        return {unit: "KB", divisor: 1024}
    } else if (maxBytes < 10 * 1024 * 1024 * 1024) { // 小于 10GB 使用 MB
        return {unit: "MB", divisor: 1024 * 1024}
    } else {
        return {unit: "GB", divisor: 1024 * 1024 * 1024}
    }
}

// 協議號對應名稱
const getProtocolName = (protocol: number): string => {
    switch (protocol) {
        case 1: return 'ICMP'
        case 6: return 'TCP'
        case 17: return 'UDP'
        case 47: return 'GRE'
        case 50: return 'ESP'
        case 51: return 'AH'
        case 58: return 'ICMPv6'
        default: return `Proto ${protocol}`
    }
}

// 解析流量資料
const parseFlowData = (rawData: any): any => {
    try {
        if (typeof rawData === 'object' && rawData !== null) {
            return rawData
        }
        return JSON.parse(rawData)
    } catch (error) {
        console.error("Error parsing flow data:", error)
        return {}
    }
}

const UpdateControl: React.FC<UpdateControlProps> = ({
                                                         updateInterval,
                                                         setUpdateInterval,
                                                         isPaused,
                                                         setIsPaused,
                                                         lastUpdateTime,
                                                         connectionStatus
                                                     }) => {
    const { actualTheme } = useTheme()
    const isDark = actualTheme === 'dark'
    const { t } = useTranslation()

    return (
        <div className="flex items-center space-x-4">
            {/* 更新頻率控制 */}
            <div className="flex items-center space-x-2">
                <FontAwesomeIcon icon={faClock} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                <label className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{t('dashboard.update_interval')}</label>
                <select
                    value={updateInterval}
                    onChange={(e) => setUpdateInterval(Number(e.target.value))}
                    className="text-sm border border-gray-300 rounded px-2 py-1 bg-white focus:outline-none focus:border-blue-500"
                >
                    {UPDATE_INTERVALS.map(interval => (
                        <option key={interval.value} value={interval.value}>
                            {interval.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* 暫停/恢復按鈕 */}
            <button
                onClick={() => setIsPaused(!isPaused)}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors flex items-center space-x-1 ${
                    isPaused
                        ? "bg-green-100 text-green-700 hover:bg-green-200"
                        : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                }`}
            >
                <FontAwesomeIcon icon={isPaused ? faPlay : faPause} className="text-xs" />
                <span>{isPaused ? t('dashboard.resume') : t('dashboard.pause')}</span>
            </button>

            {/* 連接狀態和最後更新時間 */}
            <div className="flex items-center space-x-4">
                {lastUpdateTime && (
                    <div className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                        {t('dashboard.last_update', { time: lastUpdateTime.toLocaleTimeString() })}
                    </div>
                )}
            </div>
        </div>
    );
};

const EChartsComponent: React.FC<EChartsComponentProps> = ({ data, type, isPaused }) => {
    const chartRef = useRef<ReactEcharts>(null)
    const { actualTheme } = useTheme()
    const { t } = useTranslation()

    const isDark = actualTheme === 'dark'

    // 获取图表配置
    const getOption = useCallback(() => {
        if (!data.ingressSource.length && !data.egressSource.length) {
            // Show empty chart with 0 baseline instead of blank
            const now = new Date()
            const emptyLabels = Array.from({ length: 5 }, (_, i) => {
                const t = new Date(now.getTime() - (4 - i) * 5000)
                return t.toLocaleTimeString()
            })
            const colors = type === 'ipv4'
                ? ['#3B82F6', '#EF4444']
                : ['#10B981', '#F59E0B']
            return {
                grid: { top: 40, right: 15, bottom: 30, left: 60, containLabel: false },
                xAxis: { type: 'category', data: emptyLabels, axisLabel: { color: isDark ? '#9CA3AF' : '#6B7280', fontSize: 10 }, axisLine: { lineStyle: { color: isDark ? '#374151' : '#E5E7EB' } } },
                yAxis: { type: 'value', min: 0, axisLabel: { color: isDark ? '#9CA3AF' : '#6B7280', fontSize: 10, formatter: '0 B' }, splitLine: { lineStyle: { color: isDark ? 'rgba(55, 65, 81, 0.5)' : 'rgba(229, 231, 235, 0.8)' } } },
                series: [
                    { name: t('dashboard.ingress_traffic', { type: type.toUpperCase() }), type: 'line', data: [0, 0, 0, 0, 0], itemStyle: { color: colors[0] }, lineStyle: { width: 2 } },
                    { name: t('dashboard.egress_traffic', { type: type.toUpperCase() }), type: 'line', data: [0, 0, 0, 0, 0], itemStyle: { color: colors[1] }, lineStyle: { width: 2 } },
                ],
            }
        }

        // 验证資料完整性
        const validateData = (dataArray: TrendDataPoint[]) => {
            return dataArray.every(point =>
                point &&
                typeof point.value === 'number' &&
                !isNaN(point.value) &&
                point.time
            )
        }

        if (!validateData(data.ingressSource) || !validateData(data.egressSource)) {
            console.warn(`Invalid chart data detected for ${type}, skipping update`)
            return {}
        }

        // 基本面積圖顏色配置
        const colors = type === 'ipv4'
            ? ['#3B82F6', '#EF4444'] // 藍色和紅色
            : ['#10B981', '#F59E0B'] // 綠色和黃色

        // 确保时间轴資料一致性，并根据資料动态调整单位
        const timeLabels = data.ingressSource.map(point => point.time)

        // 合并所有資料来确定最佳单位
        const allData = [...data.ingressSource, ...data.egressSource]
        const {unit, divisor} = getBestChartUnit(allData)

        // 根据最佳单位转换資料
        const ingressValues = data.ingressSource.map(point =>
            typeof point.value === 'number' && !isNaN(point.value) ?
                Math.max(0, point.value / divisor) : 0
        )
        const egressValues = data.egressSource.map(point =>
            typeof point.value === 'number' && !isNaN(point.value) ?
                Math.max(0, point.value / divisor) : 0
        )

        return {
            // 關閉所有動畫
            animation: false,

            title: {
                text: '',
                left: 'center',
                textStyle: {
                    fontSize: 16,
                    fontWeight: 'bold',
                    color: isPaused ? '#F59E0B' : (isDark ? '#E5E7EB' : '#374151')
                }
            },
            tooltip: {
                trigger: 'axis',
                axisPointer: {
                    type: 'cross',
                    label: {
                        backgroundColor: isDark ? '#4B5563' : '#6a7985'
                    }
                },
                backgroundColor: isDark ? 'rgba(31, 41, 55, 0.95)' : 'rgba(0, 0, 0, 0.8)',
                borderColor: isDark ? '#4B5563' : 'transparent',
                textStyle: {
                    color: isDark ? '#F3F4F6' : '#fff'
                },
                formatter: function(params: any) {
                    let result = `${t('dashboard.tooltip_time', { time: params[0].name })}<br/>`
                    let totalTraffic = 0
                    params.forEach((param: any) => {
                        const value = typeof param.value === 'number' ? param.value : 0
                        result += `${param.seriesName}: ${value.toFixed(2)} ${unit}<br/>`
                        totalTraffic += value
                    })
                    result += `<b>${t('dashboard.tooltip_total', { value: totalTraffic.toFixed(2), unit })}</b>`
                    return result
                }
            },
            legend: {
                data: [
                    t('dashboard.ingress_traffic', { type: type.toUpperCase() }),
                    t('dashboard.egress_traffic', { type: type.toUpperCase() })
                ],
                top: 30,
                textStyle: {
                    color: isDark ? '#D1D5DB' : '#6B7280'
                }
            },
            grid: {
                left: '3%',
                right: '4%',
                bottom: '3%',
                top: '60px',
                containLabel: true
            },
            xAxis: {
                type: 'category',
                boundaryGap: false,
                data: timeLabels,
                axisLabel: {
                    color: isDark ? '#9CA3AF' : '#6B7280',
                    rotate: 45,
                    interval: Math.max(1, Math.floor(timeLabels.length / 6))
                },
                axisLine: {
                    lineStyle: {
                        color: isDark ? '#F3F4F6' : '#858997',
                    }
                },
                splitLine: {
                    show: false
                }
            },
            yAxis: {
                type: 'value',
                name: t('dashboard.traffic_unit', { unit }),
                nameTextStyle: {
                    color: isDark ? '#9CA3AF' : '#6B7280'
                },
                axisLabel: {
                    color: isDark ? '#9CA3AF' : '#6B7280',
                    formatter: `{value} ${unit}`
                },
                axisLine: {
                    lineStyle: {
                        color: isDark ? '#4B5563' : '#E5E7EB'
                    }
                },
                splitLine: {
                    lineStyle: {
                        color: isDark ? '#F3F4F6' : '#858997'
                    }
                },
                min: 0
            },
            series: [
                {
                    name: t('dashboard.ingress_traffic', { type: type.toUpperCase() }),
                    type: 'line',
                    smooth: true,
                    smoothMonotone: 'x',
                    symbol: 'circle',
                    symbolSize: 4,
                    showSymbol: true,
                    itemStyle: {
                        color: colors[0]
                    },
                    lineStyle: {
                        width: 2.5,
                        color: colors[0],
                        cap: 'round',
                        join: 'round'
                    },
                    areaStyle: {
                        color: {
                            type: 'linear',
                            x: 0,
                            y: 0,
                            x2: 0,
                            y2: 1,
                            colorStops: [{
                                offset: 0, color: colors[0] + '80'
                            }, {
                                offset: 1, color: colors[0] + '20'
                            }]
                        }
                    },
                    data: ingressValues,
                    emphasis: {
                        focus: 'series',
                        lineStyle: {
                            width: 3
                        },
                        itemStyle: {
                            shadowBlur: 10,
                            shadowColor: colors[0] + '80'
                        }
                    },
                    animation: false
                },
                {
                    name: t('dashboard.egress_traffic', { type: type.toUpperCase() }),
                    type: 'line',
                    smooth: true,
                    smoothMonotone: 'x',
                    symbol: 'circle',
                    symbolSize: 4,
                    showSymbol: true,
                    itemStyle: {
                        color: colors[1]
                    },
                    lineStyle: {
                        width: 2.5,
                        color: colors[1],
                        cap: 'round',
                        join: 'round'
                    },
                    areaStyle: {
                        color: {
                            type: 'linear',
                            x: 0,
                            y: 0,
                            x2: 0,
                            y2: 1,
                            colorStops: [{
                                offset: 0, color: colors[1] + '80'
                            }, {
                                offset: 1, color: colors[1] + '20'
                            }]
                        }
                    },
                    data: egressValues,
                    emphasis: {
                        focus: 'series',
                        lineStyle: {
                            width: 3
                        },
                        itemStyle: {
                            shadowBlur: 10,
                            shadowColor: colors[1] + '80'
                        }
                    },
                    animation: false
                }
            ]
        }
    }, [data, type, isPaused, isDark])

    // 处理图表事件
    const onChartReady = useCallback((chart: any) => {
        console.log(`${type} chart ready`)
    }, [type])

    const onEvents = {
        'click': (params: any) => {
            console.log('Chart clicked:', params)
        }
    }

    return (
        <ReactEcharts
            ref={chartRef}
            option={getOption()}
            style={{ width: '100%', height: '320px' }}
            onChartReady={onChartReady}
            onEvents={onEvents}
            notMerge={false}
            lazyUpdate={true}
            theme="default"
        />
    )
}

const DONUT_COLORS: Array<{ start: string; end: string }> = [
    { start: '#EF4444', end: '#DC2626' },
    { start: '#F59E0B', end: '#D97706' },
    { start: '#3B82F6', end: '#2563EB' },
    { start: '#10B981', end: '#059669' },
    { start: '#8B5CF6', end: '#7C3AED' },
    { start: '#EC4899', end: '#DB2777' },
    { start: '#F97316', end: '#EA580C' },
    { start: '#06B6D4', end: '#0891B2' },
    { start: '#84CC16', end: '#65A30D' },
    { start: '#6366F1', end: '#4F46E5' }
]

const PROTOCOL_COLORS: Array<{ start: string; end: string }> = [
    { start: '#3B82F6', end: '#2563EB' },
    { start: '#10B981', end: '#059669' },
    { start: '#F59E0B', end: '#D97706' },
    { start: '#8B5CF6', end: '#7C3AED' },
    { start: '#EC4899', end: '#DB2777' },
    { start: '#06B6D4', end: '#0891B2' },
    { start: '#EF4444', end: '#DC2626' },
    { start: '#F97316', end: '#EA580C' },
    { start: '#84CC16', end: '#65A30D' },
    { start: '#6366F1', end: '#4F46E5' }
]

const DonutChart: React.FC<{
    data: Record<string, number>
    colors?: Array<{ start: string; end: string }>
    totalLabel?: string
}> = ({ data, colors = DONUT_COLORS, totalLabel = 'Total' }) => {
    const { actualTheme } = useTheme()
    const { t } = useTranslation()
    const isDark = actualTheme === 'dark'

    const chartData = Object.entries(data)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)

    const totalAttacks = chartData.reduce((sum, item) => sum + item.value, 0)

    const getOption = () => {
        if (chartData.length === 0) {
            return {
                graphic: {
                    elements: [{
                        type: 'group',
                        left: 'center',
                        top: 'center',
                        children: [
                            {
                                type: 'text',
                                style: {
                                    text: t('dashboard.no_threats'),
                                    fontSize: 14,
                                    fill: isDark ? '#6B7280' : '#9CA3AF',
                                    textAlign: 'center'
                                }
                            }
                        ]
                    }]
                }
            }
        }

        return {
            graphic: { elements: [] },
            tooltip: {
                trigger: 'item',
                backgroundColor: isDark ? 'rgba(31, 41, 55, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                borderColor: isDark ? '#4B5563' : '#E5E7EB',
                borderWidth: 1,
                textStyle: {
                    color: isDark ? '#F3F4F6' : '#1F2937'
                },
                formatter: (params: any) => {
                    const colorDot = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${params.color};margin-right:6px;"></span>`
                    return `${colorDot}<b>${params.name}</b><br/>${t('dashboard.count')}: ${params.value}<br/>${t('dashboard.proportion')}: ${params.percent}%`
                }
            },
            series: [
                {
                    type: 'pie',
                    radius: ['50%', '78%'],
                    center: ['50%', '50%'],
                    silent: true,
                    avoidLabelOverlap: true,
                    itemStyle: {
                        borderRadius: 6,
                        borderColor: isDark ? '#4B5563' : '#fff',
                        borderWidth: 3
                    },
                    label: {
                        show: true,
                        position: 'center',
                        formatter: () => `{total|${totalAttacks}}\n{label|${totalLabel}}`,
                        rich: {
                            total: {
                                fontSize: 28,
                                fontWeight: 'bold',
                                color: isDark ? '#F3F4F6' : '#1F2937',
                                lineHeight: 36
                            },
                            label: {
                                fontSize: 13,
                                color: isDark ? '#9CA3AF' : '#6B7280',
                                lineHeight: 22
                            }
                        }
                    },
                    labelLine: {
                        show: false
                    },
                    data: chartData.map((item, index) => {
                        const colorPair = colors[index % colors.length]
                        return {
                            ...item,
                            itemStyle: {
                                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                                    { offset: 0, color: colorPair.start },
                                    { offset: 1, color: colorPair.end }
                                ])
                            }
                        }
                    }),
                    animationType: 'scale',
                    animationEasing: 'elasticOut',
                    animationDelay: () => Math.random() * 200
                }
            ]
        }
    }

    return (
        <div>
            <ReactEcharts
                option={getOption()}
                style={{ width: '100%', height: '280px' }}
                notMerge={true}
                lazyUpdate={true}
            />
            {chartData.length > 0 && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2 px-2">
                    {chartData.map((item, index) => {
                        const colorPair = colors[index % colors.length]
                        const percent = totalAttacks > 0 ? ((item.value / totalAttacks) * 100).toFixed(1) : '0'
                        return (
                            <div key={item.name} className="flex items-center justify-between text-sm">
                                <div className="flex items-center min-w-0">
                                    <span
                                        className="w-3 h-3 rounded-full flex-shrink-0 mr-2"
                                        style={{ background: colorPair.start }}
                                    />
                                    <span className={`truncate ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                                        {item.name}
                                    </span>
                                </div>
                                <div className="flex items-center space-x-2 ml-2 flex-shrink-0">
                                    <span className={`font-semibold ${isDark ? 'text-gray-200' : 'text-gray-900'}`}>
                                        {item.value}
                                    </span>
                                    <span className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                                        {percent}%
                                    </span>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

// Module-level cache to persist chart data across page navigations
const _chartCache: {
    trendIPv4: TrendData
    trendIPv6: TrendData
    attackTypes: Record<string, number>
    protocols: Record<string, number>
    networkData: any
} = {
    trendIPv4: { ingressSource: [], egressSource: [] },
    trendIPv6: { ingressSource: [], egressSource: [] },
    attackTypes: {},
    protocols: {},
    networkData: {},
}

const Dashboard: React.FC = () => {
    const { actualTheme } = useTheme()
    const { t } = useTranslation()
    const { getFlowStream, getAlertStream, updateFlowSubscription } = useContext(WebsocketContext)
    const [isLoading, setIsLoading] = useState(false)
    const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>('connected')
    const [networkData, setNetworkData] = useState<any>(_chartCache.networkData)

    // 更新频率控制和暂停功能
    const [updateInterval, setUpdateInterval] = useState<number>(2000)
    const [isPaused, setIsPaused] = useState<boolean>(false)
    const [lastUpdateTime, setLastUpdateTime] = useState<Date | null>(null)

    // API 时间范围控制
    const [apiTimeRange, setApiTimeRange] = useState<string>("1min")

    // 攻擊類型與協議統計
    const [attackTypeCounts, setAttackTypeCounts] = useState<Record<string, number>>(_chartCache.attackTypes)
    const [protocolCounts, setProtocolCounts] = useState<Record<string, number>>(_chartCache.protocols)

    // 用于存储最新資料的 refs
    const latestDataRef = useRef<any>({})
    const lastUpdateRef = useRef<number>(0)
    const updateIntervalRef = useRef<number>(updateInterval)
    const isPausedRef = useRef<boolean>(isPaused)

    const isDark = actualTheme === 'dark'

    // 同步 refs 与 state
    useEffect(() => {
        updateIntervalRef.current = updateInterval
    }, [updateInterval])

    useEffect(() => {
        isPausedRef.current = isPaused
    }, [isPaused])

    // IPv4 和 IPv6 趨勢資料 — initialize from cache
    const [trendDataIPv4, setTrendDataIPv4] = useState<TrendData>(_chartCache.trendIPv4)
    const [trendDataIPv6, setTrendDataIPv6] = useState<TrendData>(_chartCache.trendIPv6)

    // Sync state to module-level cache for persistence across navigations
    useEffect(() => { _chartCache.trendIPv4 = trendDataIPv4 }, [trendDataIPv4])
    useEffect(() => { _chartCache.trendIPv6 = trendDataIPv6 }, [trendDataIPv6])
    useEffect(() => { _chartCache.attackTypes = attackTypeCounts }, [attackTypeCounts])
    useEffect(() => { _chartCache.protocols = protocolCounts }, [protocolCounts])
    useEffect(() => { _chartCache.networkData = networkData }, [networkData])

    // 當前流量資料
    const [trafficData, setTrafficData] = useState<TrafficData>({
        ipv4: {
            ingressSource: 0,
            egressSource: 0
        },
        ipv6: {
            ingressSource: 0,
            egressSource: 0
        }
    })

    // Chart updates now happen inline in flow subscription

    // 定时更新控制器 - 仅在非即時模式且未暂停时工作
    useEffect(() => {
        if (updateInterval === 0 || isPaused) {
            return
        }

        const intervalId = setInterval(() => {
            const now = Date.now()
            if (Object.keys(latestDataRef.current).length > 0 &&
                (now - lastUpdateRef.current) >= updateInterval &&
                !isPausedRef.current) {
                lastUpdateRef.current = now
            }
        }, Math.min(updateInterval / 4, 1000)) // 检查频率为更新间隔的1/4，最少1秒

        return () => clearInterval(intervalId)
    }, [updateInterval, isPaused])

    // Update flow subscription when time range changes
    useEffect(() => {
        const windowMap: Record<string, number> = { '1min': 60, '10min': 600, '1hour': 3600 }
        updateFlowSubscription({
            interval_secs: 5,
            window_secs: windowMap[apiTimeRange] || 60,
        })
    }, [apiTimeRange, updateFlowSubscription])

    // Subscribe to unified flow stream
    useEffect(() => {
        setTrendDataIPv4({ ingressSource: [], egressSource: [] })
        setTrendDataIPv6({ ingressSource: [], egressSource: [] })
        latestDataRef.current = {}
        setConnectionStatus('connecting')

        const subscription = getFlowStream().subscribe({
            next: (flows: any) => {
                if (!flows || !Array.isArray(flows)) return

                // Aggregate flows by direction for ingress/egress bytes
                let ingressBytes = 0
                let egressBytes = 0

                flows.forEach((flow: any) => {
                    const bytes = (flow.fwd_bytes || 0) + (flow.bwd_bytes || 0)
                    if (flow.direction === 'ingress') {
                        ingressBytes += bytes
                    } else {
                        egressBytes += bytes
                    }
                })

                // Store in latestDataRef for calculateThroughput compatibility
                latestDataRef.current = {
                    ingress_source: { ipv4: ingressBytes },
                    egress_source: { ipv4: egressBytes },
                }

                // Update traffic data
                setTrafficData({
                    ipv4: { ingressSource: ingressBytes, egressSource: egressBytes },
                    ipv6: { ingressSource: 0, egressSource: 0 },
                })

                // Update chart (throttled)
                const now = Date.now()
                const shouldUpdate = !isPausedRef.current &&
                    (updateIntervalRef.current === 0 || (now - lastUpdateRef.current) >= updateIntervalRef.current)

                if (shouldUpdate) {
                    const currentTime = new Date().toLocaleTimeString('zh-TW', {
                        hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit'
                    })
                    const maxPoints = 16
                    const addPoint = (prev: TrendDataPoint[], value: number) => {
                        const updated = [...prev, { time: currentTime, value }]
                        return updated.length > maxPoints ? updated.slice(-maxPoints) : updated
                    }
                    setTrendDataIPv4(prev => ({
                        ingressSource: addPoint(prev.ingressSource, ingressBytes),
                        egressSource: addPoint(prev.egressSource, egressBytes),
                    }))
                    setLastUpdateTime(new Date())
                    lastUpdateRef.current = now
                }

                setConnectionStatus('connected')
                setIsLoading(false)
            },
            error: () => {
                setConnectionStatus('error')
                setIsLoading(false)
            }
        })

        return () => subscription.unsubscribe()
    }, [getFlowStream, apiTimeRange])

    // Subscribe to alert stream
    useEffect(() => {
        const subscription = getAlertStream().subscribe({
            next: (rawData: any) => {
                try {
                    const data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData
                    if (data && data.is_attack) {
                        if (data.attack_type) {
                            setAttackTypeCounts(prev => ({
                                ...prev,
                                [data.attack_type]: (prev[data.attack_type] || 0) + 1
                            }))
                        }
                        if (data.protocol !== undefined) {
                            const protoName = getProtocolName(data.protocol)
                            setProtocolCounts(prev => ({
                                ...prev,
                                [protoName]: (prev[protoName] || 0) + 1
                            }))
                        }
                    }
                } catch (error) {
                    console.error("Error parsing AI alert for dashboard:", error)
                }
            },
            error: (error: any) => {
                console.error("AI Alert stream error in dashboard:", error)
            }
        })

        return () => subscription.unsubscribe()
    }, [getAlertStream])

    // 統計卡片資料
    const statsCards = [
        {
            title: t('dashboard.ipv4_ingress'),
            value: formatBytes(trafficData.ipv4.ingressSource),
            icon: faGlobe,
            color: 'from-blue-500 to-blue-600',
            iconColor: 'text-blue-600',
            bgColor: 'bg-blue-50'
        },
        {
            title: t('dashboard.ipv4_egress'),
            value: formatBytes(trafficData.ipv4.egressSource),
            icon: faNetworkWired,
            color: 'from-red-500 to-red-600',
            iconColor: 'text-red-600',
            bgColor: 'bg-red-50'
        },
        {
            title: t('dashboard.ipv6_ingress'),
            value: formatBytes(trafficData.ipv6.ingressSource),
            icon: faGlobe,
            color: 'from-green-500 to-green-600',
            iconColor: 'text-green-600',
            bgColor: 'bg-green-50'
        },
        {
            title: t('dashboard.ipv6_egress'),
            value: formatBytes(trafficData.ipv6.egressSource),
            icon: faNetworkWired,
            color: 'from-yellow-500 to-yellow-600',
            iconColor: 'text-yellow-600',
            bgColor: 'bg-yellow-50'
        }
    ]

    if (isLoading) {
        return (
            <>
                <Head>
                    <title>NetGuardia</title>
                </Head>
                <Layout>
                    <div className="flex items-center justify-center w-full h-full min-h-[calc(100vh-4rem)]">
                        <div className="flex flex-col items-center space-y-4">
                            <LoadingSpinner />
                        </div>
                    </div>
                </Layout>
            </>
        )
    }

    if (connectionStatus === 'error') {
        return (
            <>
                <Head>
                    <title>NetGuardia</title>
                </Head>
                <Layout>
                    <div className="flex items-center justify-center min-h-[60vh]">
                        <div className="text-center">
                            <div className="text-red-500 text-6xl mb-4">
                                <FontAwesomeIcon icon={faServer} />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-800 mb-2">{t('dashboard.connection_error')}</h2>
                            <p className="text-gray-600 mb-4">{t('dashboard.connection_error_desc')}</p>
                            <button
                                onClick={() => window.location.reload()}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                            >
                                Reload
                            </button>
                        </div>
                    </div>
                </Layout>
            </>
        )
    }

    return (
        <>
            <Head>
                <title>NetGuardia</title>
                <meta name="description" content="NetGuardia Network Traffic Monitoring Dashboard" />
            </Head>

            <Layout>
                {/* 頁面標題 */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8"
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('dashboard.title')}</h1>
                            <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                                {t('dashboard.subtitle')}
                            </p>
                        </div>

                        {/* 控制區域 - 統一在同一排 */}
                        <div className="flex items-center space-x-6">
                            {/* API 時間範圍控制 */}
                            <div className="flex items-center space-x-2">
                                <FontAwesomeIcon icon={faClock} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                                {<label className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{t('dashboard.time_range')}</label>}
                                <select
                                    value={apiTimeRange}
                                    onChange={(e) => setApiTimeRange(e.target.value)}
                                    className="text-sm border border-gray-300 rounded px-3 py-1 bg-white focus:outline-none focus:border-blue-500"
                                >
                                    <option value="1min">{t('dashboard.time_1min')}</option>
                                    <option value="10min">{t('dashboard.time_10min')}</option>
                                    <option value="1hour">{t('dashboard.time_1hour')}</option>
                                </select>
                            </div>

                            {/* 更新控制面板 */}
                            <UpdateControl
                                updateInterval={updateInterval}
                                setUpdateInterval={setUpdateInterval}
                                isPaused={isPaused}
                                setIsPaused={setIsPaused}
                                lastUpdateTime={lastUpdateTime}
                                connectionStatus={connectionStatus}
                            />
                        </div>
                    </div>
                </motion.div>

                {/* 統計卡片 */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                    {statsCards.map((card, index) => (
                        <motion.div
                            key={card.title}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className={`${isDark ? 'bg-gray-600' : 'bg-white'} rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow duration-300`}
                        >
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                                        {card.title}
                                    </p>
                                    <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
                                        {card.value}
                                    </p>
                                </div>
                                <div className={`${card.bgColor} p-3 rounded-lg`}>
                                    <FontAwesomeIcon
                                        icon={card.icon}
                                        className={`${card.iconColor} text-xl`}
                                    />
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* 圖表區域 */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                    {/* IPv4 圖表 */}
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.5 }}
                        className={`${isDark ? 'bg-gray-600' : 'bg-white'} rounded-lg shadow-md p-6`}
                    >
                        <div className="flex items-center mb-4">
                            <FontAwesomeIcon icon={faChartLine} className="text-blue-600 mr-2" />
                            <h2 className={`text-xl font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{t('dashboard.ipv4_trends')}</h2>
                        </div>
                        <EChartsComponent
                            data={trendDataIPv4}
                            type="ipv4"
                            isPaused={isPaused}
                        />
                    </motion.div>

                    {/* IPv6 圖表 */}
                    <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.6 }}
                        className={`${isDark ? 'bg-gray-600' : 'bg-white'} rounded-lg shadow-md p-6`}
                    >
                        <div className="flex items-center mb-4">
                            <FontAwesomeIcon icon={faChartLine} className="text-green-600 mr-2" />
                            <h2 className={`text-xl font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{t('dashboard.ipv6_trends')}</h2>
                        </div>
                        <EChartsComponent
                            data={trendDataIPv6}
                            type="ipv6"
                            isPaused={isPaused}
                        />
                    </motion.div>
                </div>

                {/* 攻擊統計圓餅圖 */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mt-8">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.7 }}
                        className={`${isDark ? 'bg-gray-600' : 'bg-white'} rounded-lg shadow-md p-6`}
                    >
                        <div className="flex items-center mb-4">
                            <FontAwesomeIcon icon={faShieldAlt} className="text-red-500 mr-2" />
                            <h2 className={`text-xl font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{t('dashboard.attack_type_dist')}</h2>
                        </div>
                        <DonutChart data={attackTypeCounts} totalLabel={t('dashboard.total')} />
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.8 }}
                        className={`${isDark ? 'bg-gray-600' : 'bg-white'} rounded-lg shadow-md p-6`}
                    >
                        <div className="flex items-center mb-4">
                            <FontAwesomeIcon icon={faNetworkWired} className="text-blue-500 mr-2" />
                            <h2 className={`text-xl font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{t('dashboard.attack_proto_dist')}</h2>
                        </div>
                        <DonutChart data={protocolCounts} colors={PROTOCOL_COLORS} totalLabel={t('dashboard.total')} />
                    </motion.div>
                </div>
            </Layout>
        </>
    )
}

export default Dashboard