import React, { useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import Head from 'next/head'
import { motion, AnimatePresence } from 'framer-motion'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
    faRobot,
    faShieldAlt,
    faExclamationTriangle,
    faFilter,
    faCheck,
    faNetworkWired,
    faGlobe,
    faTimes,
    faInfoCircle,
    faClock,
    faArrowRight,
    faEye,
    faList,
    faPause,
    faPlay,
    faRefresh
} from '@fortawesome/free-solid-svg-icons'
import { WebsocketContext } from '../providers/WebSocketProvider'
import { useTheme } from '../providers/ThemeProvider'
import { useTranslation } from 'react-i18next'
import { putData } from '../utils/connectionUtils'
import { urls } from '../config'
import Layout from '../components/Layout'
import LoadingSpinner from '../components/LoadingSpinner'
import {
    AlertLog,
    PriorityInfo,
    NotificationProps,
    AlertDetailsProps,
    AlertItemProps,
    FilterButtonProps
} from '../types/AIDetectionTypes'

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

// 更新频率选項 (毫秒)
const UPDATE_INTERVALS = [
    { label: "immediate", value: 0 },
    { label: "1s", value: 1000 },
    { label: "3s", value: 3000 },
    { label: "5s", value: 5000 },
    { label: "10s", value: 10000 }
]

// 格式化時間戳
const formatTimestamp = (timestamp: number): string => {
    if (!timestamp) return 'N/A'
    const date = new Date(timestamp * 1000)
    return date.toLocaleString('zh-TW', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    })
}

// 解析 AI 日誌數據
const parseAILogData = (rawData: any): AlertLog | null => {
    try {
        const data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData
        if (!data || typeof data !== 'object') return null

        return {
            timestamp: data.timestamp || 0,
            flow_key: data.flow_key || '',
            src_ip: data.src_ip || 'Unknown',
            dst_ip: data.dst_ip || 'Unknown',
            src_port: data.src_port || 0,
            dst_port: data.dst_port || 0,
            protocol: data.protocol || 0,
            is_attack: data.is_attack ?? false,
            attack_type: data.attack_type || 'Unknown',
            confidence: data.confidence || 0,
            ae_score: data.ae_score || 0,
            rf_score: data.rf_score || 0,
            ensemble_score: data.ensemble_score || 0
        }
    } catch (error) {
        return null
    }
}

// 根據 confidence 獲取威脅等級
const getThreatLevel = (confidence: number): 'critical' | 'high' | 'medium' | 'low' => {
    if (confidence >= 0.9) return 'critical'
    if (confidence >= 0.7) return 'high'
    if (confidence >= 0.5) return 'medium'
    return 'low'
}

// 根據威脅等級獲取對應的顏色和圖標
const getPriorityInfo = (confidence: number): PriorityInfo => {
    const level = getThreatLevel(confidence)

    switch (level) {
        case 'critical':
            return {
                color: '#e53e3e',
                bgColor: 'rgba(239, 68, 68, 0.1)',
                icon: faExclamationTriangle,
                label: 'critical'
            }
        case 'high':
            return {
                color: '#dd6b20',
                bgColor: 'rgba(251, 146, 60, 0.1)',
                icon: faExclamationTriangle,
                label: 'high'
            }
        case 'medium':
            return {
                color: '#d69e2e',
                bgColor: 'rgba(251, 191, 36, 0.1)',
                icon: faExclamationTriangle,
                label: 'medium'
            }
        case 'low':
            return {
                color: '#38a169',
                bgColor: 'rgba(34, 197, 94, 0.1)',
                icon: faExclamationTriangle,
                label: 'low'
            }
    }
}

// 通知組件
const Notification: React.FC<NotificationProps> = ({ message, type, onClose }) => {
    useEffect(() => {
        const timer = setTimeout(() => {
            onClose()
        }, 4000)

        return () => clearTimeout(timer)
    }, [onClose])

    const typeStyles = {
        success: 'bg-green-100 border-green-400 text-green-700',
        error: 'bg-red-100 border-red-400 text-red-700',
        warning: 'bg-yellow-100 border-yellow-400 text-yellow-700',
        info: 'bg-blue-100 border-blue-400 text-blue-700'
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -50, scale: 0.95 }}
            className={`fixed top-4 right-4 z-50 px-4 py-3 border rounded-lg shadow-lg max-w-md ${typeStyles[type]}`}
        >
            <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{message}</span>
                <button
                    onClick={onClose}
                    className="ml-3 text-xl font-bold hover:opacity-70 transition-opacity"
                >
                    ×
                </button>
            </div>
        </motion.div>
    )
}

// 警報詳情組件
const AlertDetails: React.FC<AlertDetailsProps> = ({ log, onClose, showNotification }) => {
    const { actualTheme } = useTheme()
    const { t } = useTranslation()
    const isDark = actualTheme === 'dark'
    const priorityInfo = getPriorityInfo(log.confidence)

    // 判斷 IP 是 IPv4 還是 IPv6
    const isIPv6Source = log.src_ip.includes(':') && !log.src_ip.includes('.')
    const isIPv6Dest = log.dst_ip.includes(':') && !log.dst_ip.includes('.')

    // 處理添加到黑名單
    const handleBlockIP = useCallback((ip: string, port: number, isSource: boolean, blockAllPorts = false) => {
        const isIPv6 = isSource ? isIPv6Source : isIPv6Dest
        const formattedIp = isIPv6 ? `[${ip}]` : ip
        const ipVersion = isIPv6 ? 'ipv6' : 'ipv4'
        const url = urls.acl[ipVersion]('source', 'blacklist')

        const portToSend = blockAllPorts ? "0" : String(port)
        const displayPort = blockAllPorts ? "*" : String(port)

        putData(
            url,
            `${formattedIp}:${portToSend}`,
            () => {
                showNotification(t('ai_detection.added_to_blacklist', { entry: `${ip}:${displayPort}` }), "success")
            },
            (error) => {
                showNotification(t('ai_detection.blacklist_failed', { error: error.message }), "error")
            }
        )
    }, [isIPv6Source, isIPv6Dest, showNotification])

    // 處理添加到白名單
    const handleAllowIP = useCallback((ip: string, port: number, isSource: boolean, allowAllPorts = false) => {
        const isIPv6 = isSource ? isIPv6Source : isIPv6Dest
        const formattedIp = isIPv6 ? `[${ip}]` : ip
        const ipVersion = isIPv6 ? 'ipv6' : 'ipv4'
        const url = urls.acl[ipVersion]('source', 'whitelist')

        const portToSend = allowAllPorts ? "0" : String(port)
        const displayPort = allowAllPorts ? "*" : String(port)

        putData(
            url,
            `${formattedIp}:${portToSend}`,
            () => {
                showNotification(t('ai_detection.added_to_whitelist', { entry: `${ip}:${displayPort}` }), "success")
            },
            (error) => {
                showNotification(t('ai_detection.whitelist_failed', { error: error.message }), "error")
            }
        )
    }, [isIPv6Source, isIPv6Dest, showNotification])

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className={`rounded-lg shadow-md p-6 max-h-[600px] overflow-y-auto ${isDark ? 'bg-gray-600' : 'bg-white'}`}
            >
                {/* 標題 */}
                <div className="flex items-center justify-between mb-6">
                    <h3 className={`text-xl font-semibold flex items-center ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                        <FontAwesomeIcon icon={faEye} className="mr-2 text-blue-600" />
                        {t('ai_detection.alert_details')}
                    </h3>
                    <button
                        onClick={onClose}
                        className={`transition-colors ${isDark ? 'text-gray-400 hover:text-gray-200' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                        <FontAwesomeIcon icon={faTimes} />
                    </button>
                </div>

                {/* 基本信息 */}
                <div className="space-y-4 mb-6">
                    <div className="flex justify-between">
                        <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.timestamp')}</span>
                        <span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{formatTimestamp(log.timestamp)}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.threat_level')}</span>
                        <span
                            className="inline-flex px-2 py-1 text-xs font-medium rounded-full"
                            style={{ backgroundColor: priorityInfo.bgColor, color: priorityInfo.color }}
                        >
                            <FontAwesomeIcon icon={priorityInfo.icon} className="mr-1" />
                            {t(`ai_detection.${priorityInfo.label}`)} ({(log.confidence * 100).toFixed(1)}%)
                        </span>
                    </div>
                    <div className="flex justify-between">
                        <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.attack_type')}</span>
                        <span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{log.attack_type}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.protocol')}</span>
                        <span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{getProtocolName(log.protocol)}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.is_attack')}</span>
                        <span className={`text-sm font-medium ${log.is_attack ? 'text-red-500' : 'text-green-500'}`}>
                            {log.is_attack ? t('ai_detection.yes') : t('ai_detection.no')}
                        </span>
                    </div>
                </div>

                {/* 評分詳情 */}
                <div className="mb-6">
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.ai_score_details')}</span>
                    <div className={`mt-2 p-3 rounded-lg space-y-2 ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}>
                        <div className="flex justify-between items-center">
                            <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.confidence')}</span>
                            <div className="flex items-center space-x-2">
                                <div className={`w-24 h-2 rounded-full ${isDark ? 'bg-gray-600' : 'bg-gray-200'}`}>
                                    <div className="h-2 rounded-full bg-blue-500" style={{ width: `${log.confidence * 100}%` }}></div>
                                </div>
                                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{(log.confidence * 100).toFixed(1)}%</span>
                            </div>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.ae_score')}</span>
                            <div className="flex items-center space-x-2">
                                <div className={`w-24 h-2 rounded-full ${isDark ? 'bg-gray-600' : 'bg-gray-200'}`}>
                                    <div className="h-2 rounded-full bg-purple-500" style={{ width: `${log.ae_score * 100}%` }}></div>
                                </div>
                                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{(log.ae_score * 100).toFixed(1)}%</span>
                            </div>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.rf_score')}</span>
                            <div className="flex items-center space-x-2">
                                <div className={`w-24 h-2 rounded-full ${isDark ? 'bg-gray-600' : 'bg-gray-200'}`}>
                                    <div className="h-2 rounded-full bg-green-500" style={{ width: `${log.rf_score * 100}%` }}></div>
                                </div>
                                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{(log.rf_score * 100).toFixed(1)}%</span>
                            </div>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.ensemble_score')}</span>
                            <div className="flex items-center space-x-2">
                                <div className={`w-24 h-2 rounded-full ${isDark ? 'bg-gray-600' : 'bg-gray-200'}`}>
                                    <div className="h-2 rounded-full bg-orange-500" style={{ width: `${log.ensemble_score * 100}%` }}></div>
                                </div>
                                <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{(log.ensemble_score * 100).toFixed(1)}%</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 連接詳情 */}
                <div className="mb-6">
                    <h4 className={`text-lg font-medium mb-3 ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{t('ai_detection.connection_details')}</h4>
                    <div className={`flex items-center justify-between rounded-lg p-4 ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}>
                        <div className="text-center">
                            <div className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.source_label')}</div>
                            <div className="text-lg font-semibold text-blue-600">{log.src_ip}</div>
                            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{t('ai_detection.port_label', { port: log.src_port })}</div>
                        </div>
                        <FontAwesomeIcon icon={faArrowRight} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                        <div className="text-center">
                            <div className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.destination_label')}</div>
                            <div className="text-lg font-semibold text-red-600">{log.dst_ip}</div>
                            <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{t('ai_detection.port_label', { port: log.dst_port })}</div>
                        </div>
                    </div>
                </div>

                {/* IP 管理操作 */}
                <div className="space-y-6">
                    <h4 className={`text-lg font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{t('ai_detection.ip_management')}</h4>

                    {/* 來源 IP 操作 */}
                    <div className={`rounded-lg p-4 ${isDark ? 'bg-blue-900/30' : 'bg-blue-50'}`}>
                        <h5 className={`font-medium mb-3 ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{t('ai_detection.source_ip', { ip: log.src_ip })}</h5>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                className="px-3 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
                                onClick={() => handleBlockIP(log.src_ip, log.src_port, true)}
                            >
                                <FontAwesomeIcon icon={faFilter} className="mr-1" />
                                {t('ai_detection.block_port', { port: log.src_port })}
                            </button>
                            <button
                                className="px-3 py-2 bg-red-700 text-white text-sm rounded-lg hover:bg-red-800 transition-colors"
                                onClick={() => handleBlockIP(log.src_ip, log.src_port, true, true)}
                            >
                                <FontAwesomeIcon icon={faFilter} className="mr-1" />
                                {t('ai_detection.block_all_ports')}
                            </button>
                            <button
                                className="px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors"
                                onClick={() => handleAllowIP(log.src_ip, log.src_port, true)}
                            >
                                <FontAwesomeIcon icon={faCheck} className="mr-1" />
                                {t('ai_detection.allow_port', { port: log.src_port })}
                            </button>
                            <button
                                className="px-3 py-2 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 transition-colors"
                                onClick={() => handleAllowIP(log.src_ip, log.src_port, true, true)}
                            >
                                <FontAwesomeIcon icon={faCheck} className="mr-1" />
                                {t('ai_detection.allow_all_ports')}
                            </button>
                        </div>
                    </div>

                    {/* 目標 IP 操作 */}
                    <div className={`rounded-lg p-4 ${isDark ? 'bg-red-900/30' : 'bg-red-50'}`}>
                        <h5 className={`font-medium mb-3 ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>{t('ai_detection.destination_ip', { ip: log.dst_ip })}</h5>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                className="px-3 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
                                onClick={() => handleBlockIP(log.dst_ip, log.dst_port, false)}
                            >
                                <FontAwesomeIcon icon={faFilter} className="mr-1" />
                                {t('ai_detection.block_port', { port: log.dst_port })}
                            </button>
                            <button
                                className="px-3 py-2 bg-red-700 text-white text-sm rounded-lg hover:bg-red-800 transition-colors"
                                onClick={() => handleBlockIP(log.dst_ip, log.dst_port, false, true)}
                            >
                                <FontAwesomeIcon icon={faFilter} className="mr-1" />
                                {t('ai_detection.block_all_ports')}
                            </button>
                            <button
                                className="px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors"
                                onClick={() => handleAllowIP(log.dst_ip, log.dst_port, false)}
                            >
                                <FontAwesomeIcon icon={faCheck} className="mr-1" />
                                {t('ai_detection.allow_port', { port: log.dst_port })}
                            </button>
                            <button
                                className="px-3 py-2 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 transition-colors"
                                onClick={() => handleAllowIP(log.dst_ip, log.dst_port, false, true)}
                            >
                                <FontAwesomeIcon icon={faCheck} className="mr-1" />
                                {t('ai_detection.allow_all_ports')}
                            </button>
                        </div>
                    </div>
                </div>
            </motion.div>
        </AnimatePresence>
    )
}

// 警報項目組件
const AlertItem: React.FC<AlertItemProps> = ({ log, index, onClick }) => {
    const { actualTheme } = useTheme()
    const isDark = actualTheme === 'dark'
    const priorityInfo = getPriorityInfo(log.confidence)

    const handleClick = useCallback(() => {
        onClick(index)
    }, [index, onClick])

    return (
        <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            className={`border rounded-lg p-4 cursor-pointer hover:shadow-md transition-shadow duration-200 ${
                isDark
                    ? 'bg-gray-700 border-gray-600 hover:bg-gray-650'
                    : 'bg-white border-gray-200'
            }`}
            onClick={handleClick}
        >
            <div className="flex items-start space-x-4">
                <div
                    className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: priorityInfo.bgColor }}
                >
                    <FontAwesomeIcon
                        icon={priorityInfo.icon}
                        style={{ color: priorityInfo.color }}
                        className="text-sm"
                    />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                        <span className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                            {formatTimestamp(log.timestamp)}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded-full ${
                            isDark ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-800'
                        }`}>
                            {log.attack_type}
                        </span>
                    </div>
                    <div className={`text-sm mb-2 line-clamp-2 ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                        <span>{log.src_ip}:{log.src_port} </span>
                        <FontAwesomeIcon icon={faArrowRight} className={isDark ? 'text-gray-500' : 'text-gray-400'} />
                        <span> {log.dst_ip}:{log.dst_port}</span>
                        <span> (proto {log.protocol})</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            log.confidence >= 0.9 ? 'bg-red-100 text-red-700' :
                                log.confidence >= 0.7 ? 'bg-orange-100 text-orange-700' :
                                    log.confidence >= 0.5 ? 'bg-yellow-100 text-yellow-700' :
                                        'bg-green-100 text-green-700'
                        }`}>
                            {(log.confidence * 100).toFixed(0)}%
                        </span>
                    </div>
                </div>
            </div>
        </motion.div>
    )
}

const FilterButton: React.FC<FilterButtonProps> = ({
                                                       isActive,
                                                       onClick,
                                                       children,
                                                       className = "",
                                                       activeClassName = "",
                                                       activeHoverClassName = ""
                                                   }) => {
    const { actualTheme } = useTheme()
    const isDark = actualTheme === 'dark'

    return (
        <button
            className={`px-4 py-2 rounded-lg transition-all duration-200 font-medium ${
                isActive
                    ? `${activeClassName || "bg-blue-600 text-white shadow-lg"} ${activeHoverClassName}`
                    : `${isDark ? 'bg-gray-700 text-gray-300 border border-gray-600 hover:bg-gray-650' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'} ${className}`
            }`}
            onClick={onClick}
        >
            {children}
        </button>
    )
}

// 主要 AI 檢測組件
const AIDetection: React.FC = () => {
    const { getAlertStream } = useContext(WebsocketContext)
    const { actualTheme } = useTheme()
    const { t } = useTranslation()
    const isDark = actualTheme === 'dark'

    const [logs, setLogs] = useState<AlertLog[]>([])
    const [selectedLogIndex, setSelectedLogIndex] = useState<number | null>(null)
    const [filterStatus, setFilterStatus] = useState<string>("all")
    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'warning' | 'info' } | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isPaused, setIsPaused] = useState(false)
    const [updateInterval, setUpdateInterval] = useState(0)
    const [lastUpdateTime, setLastUpdateTime] = useState<Date | null>(null)

    // 用於緩衝的 refs
    const bufferRef = useRef<AlertLog[]>([])
    const lastFlushRef = useRef<number>(Date.now())
    const updateIntervalRef = useRef<number>(updateInterval)

    useEffect(() => {
        updateIntervalRef.current = updateInterval
    }, [updateInterval])

    // 添加通知功能 - 使用 useCallback 保持穩定引用
    const showNotification = useCallback((message: string, type: 'success' | 'error' | 'warning' | 'info' = "success") => {
        setNotification({ message, type })
    }, [])

    const closeNotification = useCallback(() => {
        setNotification(null)
    }, [])

    // 將緩衝區的數據刷入 logs
    const flushBuffer = useCallback(() => {
        if (bufferRef.current.length === 0) return

        const newEntries = [...bufferRef.current]
        bufferRef.current = []
        lastFlushRef.current = Date.now()

        setLogs(prevLogs => [...newEntries, ...prevLogs].slice(0, 200))
        setLastUpdateTime(new Date())
    }, [])

    // 定時刷新緩衝區
    useEffect(() => {
        if (updateInterval === 0 || isPaused) return

        const timer = setInterval(() => {
            flushBuffer()
        }, updateInterval)

        return () => clearInterval(timer)
    }, [updateInterval, isPaused, flushBuffer])

    // 處理新的警報數據 - 使用 useCallback 保持穩定引用
    const processNewLogData = useCallback((rawData: any) => {
        if (isPaused) return

        try {
            const logEntry = parseAILogData(rawData)
            if (logEntry) {
                const currentInterval = updateIntervalRef.current
                if (currentInterval === 0) {
                    // immediate 模式：直接更新
                    setLogs(prevLogs => [logEntry, ...prevLogs.slice(0, 199)])
                    setLastUpdateTime(new Date())
                } else {
                    // 有間隔：放入緩衝區
                    bufferRef.current.push(logEntry)
                }
            }
        } catch (error) {
            console.error("Error processing AI alert data:", error)
        }
    }, [isPaused])

    // 設置 WebSocket 訂閱 - 主要訂閱邏輯
    useEffect(() => {
        // 設置初始加載超時，3秒後無論如何都停止加載狀態
        const loadingTimeout = setTimeout(() => {
            setIsLoading(false)
        }, 3000)

        const subscription = getAlertStream().subscribe({
            next: (data: any) => {
                clearTimeout(loadingTimeout)
                processNewLogData(data)
                setIsLoading(false)
            },
            error: (error: any) => {
                console.error("AI Alert WebSocket error:", error)
                clearTimeout(loadingTimeout)
                setIsLoading(false)
            }
        })

        return () => {
            console.log("Unsubscribing from AI Alert stream")
            clearTimeout(loadingTimeout)
            subscription.unsubscribe()
        }
    }, [getAlertStream, processNewLogData])

    // 過濾後的日誌數據
    const filteredLogs = useMemo(() => {
        if (filterStatus === "all") return logs

        return logs.filter(log => {
            const level = getThreatLevel(log.confidence)

            switch (filterStatus) {
                case "critical":
                    return level === 'critical'
                case "high":
                    return level === 'high'
                case "medium":
                    return level === 'medium'
                case "low":
                    return level === 'low'
                default:
                    return true
            }
        })
    }, [logs, filterStatus])

    // 處理點擊警報項
    const handleAlertClick = useCallback((index: number) => {
        setSelectedLogIndex(index)
    }, [])

    // 關閉詳情面板
    const handleCloseDetails = useCallback(() => {
        setSelectedLogIndex(null)
    }, [])

    // 處理切換過濾狀態
    const handleFilterChange = useCallback((status: string) => {
        setFilterStatus(status)
        setSelectedLogIndex(null)
    }, [])

    // 切換暫停狀態
    const togglePause = useCallback(() => {
        setIsPaused(!isPaused)
    }, [isPaused])

    // 統計資料
    const stats = useMemo(() => {
        const totalAlerts = logs.length
        const criticalAlerts = logs.filter(log => getThreatLevel(log.confidence) === 'critical').length
        const highAlerts = logs.filter(log => getThreatLevel(log.confidence) === 'high').length
        const uniqueIPs = new Set([...logs.map(log => log.src_ip), ...logs.map(log => log.dst_ip)]).size

        return { totalAlerts, criticalAlerts, highAlerts, uniqueIPs }
    }, [logs])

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

    return (
        <>
            <Head>
                <title>NetGuardia</title>
                <meta name="description" content="NetGuardia AI Threat Detection System" />
            </Head>

            <Layout>
                {/* 通知 */}
                <AnimatePresence>
                    {notification && (
                        <Notification
                            message={notification.message}
                            type={notification.type}
                            onClose={closeNotification}
                        />
                    )}
                </AnimatePresence>

                {/* 頁面標題 */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8"
                >
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('ai_detection.title')}</h1>
                        <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                            {t('ai_detection.subtitle')}
                        </p>
                    </div>
                </motion.div>

                {/* 過濾控制 */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-lg shadow-md p-6 mb-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                >
                    {/* 系統控制區域 */}
                    <div className={`flex flex-wrap items-center gap-4 p-3 rounded-lg ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}>
                        {/* 更新频率 */}
                        <div className="flex items-center space-x-2">
                            <FontAwesomeIcon icon={faClock} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                            <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('ai_detection.update_interval')}</span>
                            <select
                                value={updateInterval}
                                onChange={(e) => setUpdateInterval(Number(e.target.value))}
                                className={`px-3 py-1 border rounded-md text-sm focus:outline-none focus:border-blue-500 ${
                                    isDark ? 'bg-gray-600 border-gray-500 text-gray-300' : 'bg-white border-gray-300 text-gray-700'
                                }`}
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
                            onClick={togglePause}
                            className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                                isPaused
                                    ? "bg-green-100 text-green-700 hover:bg-green-200"
                                    : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                            }`}
                        >
                            <FontAwesomeIcon icon={isPaused ? faPlay : faPause} className="mr-1" />
                            {isPaused ? t('ai_detection.resume') : t('ai_detection.pause')}
                        </button>

                        {/* 最後更新時間 */}
                        {lastUpdateTime && (
                            <div className={`text-xs ml-auto ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                                {t('ai_detection.last_update', { time: lastUpdateTime.toLocaleTimeString() })}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 mb-4 mt-4">
                        <div className="flex items-center space-x-2">
                            <FontAwesomeIcon icon={faFilter} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                            <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('ai_detection.filter')}</span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <FilterButton
                                isActive={filterStatus === "all"}
                                onClick={() => handleFilterChange("all")}
                            >
                                {t('ai_detection.all')} ({logs.length})
                            </FilterButton>
                            <FilterButton
                                isActive={filterStatus === "critical"}
                                onClick={() => handleFilterChange("critical")}
                                className="border-red-200 hover:bg-red-50"
                                activeClassName="bg-red-600 text-white shadow-lg"
                                activeHoverClassName="hover:bg-red-700"
                            >
                                {t('ai_detection.critical')} ({stats.criticalAlerts})
                            </FilterButton>
                            <FilterButton
                                isActive={filterStatus === "high"}
                                onClick={() => handleFilterChange("high")}
                                className="border-orange-200 hover:bg-orange-50"
                                activeClassName="bg-orange-600 text-white shadow-lg"
                                activeHoverClassName="hover:bg-orange-700"
                            >
                                {t('ai_detection.high')} ({stats.highAlerts})
                            </FilterButton>
                            <FilterButton
                                isActive={filterStatus === "medium"}
                                onClick={() => handleFilterChange("medium")}
                                className="border-yellow-200 hover:bg-yellow-50"
                                activeClassName="bg-yellow-600 text-white shadow-lg"
                                activeHoverClassName="hover:bg-yellow-700"
                            >
                                {t('ai_detection.medium')} ({logs.filter(log => getThreatLevel(log.confidence) === 'medium').length})
                            </FilterButton>
                            <FilterButton
                                isActive={filterStatus === "low"}
                                onClick={() => handleFilterChange("low")}
                                className="border-green-200 hover:bg-green-50"
                                activeClassName="bg-green-600 text-white shadow-lg"
                                activeHoverClassName="hover:bg-green-700"
                            >
                                {t('ai_detection.low')} ({logs.filter(log => getThreatLevel(log.confidence) === 'low').length})
                            </FilterButton>
                        </div>
                    </div>
                </motion.div>

                {/* 統計卡片 */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.total_alerts')}</p>
                                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>{stats.totalAlerts}</p>
                            </div>
                            <div className="bg-blue-500 p-3 rounded-lg">
                                <FontAwesomeIcon icon={faList} className="text-white text-xl" />
                            </div>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.critical_alerts')}</p>
                                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>{stats.criticalAlerts}</p>
                            </div>
                            <div className="bg-red-500 p-3 rounded-lg">
                                <FontAwesomeIcon icon={faExclamationTriangle} className="text-white text-xl" />
                            </div>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.high_priority')}</p>
                                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>{stats.highAlerts}</p>
                            </div>
                            <div className="bg-orange-500 p-3 rounded-lg">
                                <FontAwesomeIcon icon={faExclamationTriangle} className="text-white text-xl" />
                            </div>
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{t('ai_detection.unique_ips')}</p>
                                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>{stats.uniqueIPs}</p>
                            </div>
                            <div className="bg-purple-500 p-3 rounded-lg">
                                <FontAwesomeIcon icon={faGlobe} className="text-white text-xl" />
                            </div>
                        </div>
                    </motion.div>
                </div>

                {/* 主要內容區域 */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* 警報列表 */}
                    <motion.div
                        initial={{ opacity: 0, x: -50 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1, duration: 0.25, ease: "linear" }}
                        className={selectedLogIndex !== null && filteredLogs[selectedLogIndex] ? 'lg:col-span-7' : 'lg:col-span-12'}
                    >
                        <div className={`rounded-lg shadow-md overflow-hidden flex flex-col max-h-[600px] ${isDark ? 'bg-gray-600' : 'bg-white'}`}>
                            <div className={`px-6 py-4 border-b flex-shrink-0 ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
                                <div className="flex justify-between items-center">
                                    <h2 className={`text-xl font-semibold flex items-center ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                                        <FontAwesomeIcon icon={faShieldAlt} className="mr-2 text-blue-600" />
                                        {t('ai_detection.security_alerts')}
                                    </h2>
                                    <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                                        {t('ai_detection.alerts_count', { count: filteredLogs.length })}
                                    </span>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto">
                                {filteredLogs.length === 0 ? (
                                    <div className="p-12 text-center">
                                        <FontAwesomeIcon icon={faShieldAlt} className={`text-6xl mb-4 ${isDark ? 'text-gray-500' : 'text-gray-300'}`} />
                                        <h3 className={`text-xl font-semibold mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                                            {logs.length === 0 ? t('ai_detection.no_alerts') : t('ai_detection.no_matching')}
                                        </h3>
                                        <p className={isDark ? 'text-gray-400' : 'text-gray-500'}>
                                            {logs.length === 0
                                                ? t('ai_detection.no_alerts_desc')
                                                : t('ai_detection.no_matching_desc')
                                            }
                                        </p>
                                    </div>
                                ) : (
                                    <div className="p-4 space-y-4">
                                        {filteredLogs.map((log, index) => (
                                            <AlertItem
                                                key={`alert-${index}-${log.timestamp}`}
                                                log={log}
                                                index={index}
                                                onClick={handleAlertClick}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </motion.div>

                    {/* 警報詳情 */}
                    {selectedLogIndex !== null && filteredLogs[selectedLogIndex] && (
                        <motion.div
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="lg:col-span-5"
                        >
                            <AlertDetails
                                log={filteredLogs[selectedLogIndex]}
                                onClose={handleCloseDetails}
                                showNotification={showNotification}
                            />
                        </motion.div>
                    )}
                </div>
            </Layout>
        </>
    )
}

export default AIDetection