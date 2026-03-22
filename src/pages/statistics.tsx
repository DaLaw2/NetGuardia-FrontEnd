import React, { useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import Head from 'next/head';
import { motion } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
    faChartBar,
    faNetworkWired,
    faGlobe,
    faSearch,
    faFilter,
    faSortUp,
    faSortDown,
    faSort,
    faRefresh,
    faDownload,
    faInfoCircle,
    faPause,
    faPlay,
    faClock
} from '@fortawesome/free-solid-svg-icons';
import { WebsocketContext } from "../providers/WebSocketProvider";
import { useTheme } from '../providers/ThemeProvider';
import { useTranslation } from 'react-i18next';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { } from 'rxjs';
import {
    ToggleButtonProps,
    TableHeaderProps,
    UpdateControlProps,
    ControlPanelProps,
    DataTableProps,
    NoDataStateProps,
    StatsOverviewProps
} from '../types/StatisticsTypes';

// 常量定義
const TRAFFIC_TYPES = ["source", "destination"];
const DIRECTIONS = ["ingress", "egress"];
const TIME_RANGES = ["1min", "10min", "1hour"];

// 更新频率选項 (毫秒)
const UPDATE_INTERVALS = [
    { label: "immediate", value: 0 },
    { label: "1s", value: 1000 },
    { label: "3s", value: 3000 },
    { label: "5s", value: 5000 },
    { label: "10s", value: 10000 }
];

// 格式化時間戳
const formatTimestamp = (timestamp: number | string, bootTime: number | null): string => {
    if (!timestamp || !bootTime) return "Loading...";
    const date = new Date((bootTime + Number(timestamp)) / 1e6);
    date.setHours(date.getHours() + 8); // GMT+8
    return date.toISOString().replace("T", " ").split(".")[0];
};

// 解析流量資料
const parseFlowData = (rawData: any): any => {
    try {
        if (typeof rawData === 'object' && rawData !== null) {
            return rawData;
        }
        return JSON.parse(rawData);
    } catch (error) {
        console.error("Error parsing flow data:", error);
        return {};
    }
};

// 格式化位元組大小
const formatBytes = (bytes: number): string => {
    const units = ["B", "KB", "MB", "GB", "TB"];
    if (bytes < 1024) return `${bytes} B`;

    let i = 0;
    let value = bytes;

    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }

    return `${value.toFixed(2)} ${units[i]}`;
};

// IP 排序輔助函數
const getIPSortValue = (ip: string, isIPv6: boolean): any => {
    if (isIPv6) {
        const cleanIPv6 = ip.replace(/\[|\]|:[0-9]+/g, "");
        const expandIPv6 = (ip: string) => {
            const parts = ip.split("::");
            const left = (parts[0] || "").split(":");
            const right = (parts[1] || "").split(":");
            const missingZeros = 8 - (left.length + right.length);
            const zeros = Array(missingZeros).fill("0");
            return [...left, ...zeros, ...right].map((part) => part || "0");
        };

        const expanded = expandIPv6(cleanIPv6);
        try {
            const hexString = expanded.reduce((acc, part) => acc + part.padStart(4, "0"), "");
            return BigInt("0x" + hexString);
        } catch (error) {
            console.error("Error converting IPv6 to number:", error);
            return ip;
        }
    } else {
        try {
            return ip.split(".").reduce((acc, octet) => acc * 256 + parseInt(octet, 10), 0);
        } catch (error) {
            console.error("Error converting IPv4 to number:", error);
            return ip;
        }
    }
};

const ToggleButton: React.FC<ToggleButtonProps> = ({ isActive, onClick, children, className = "" }) => {
    const { actualTheme } = useTheme();
    const isDark = actualTheme === 'dark';

    return (
        <button
            className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${className} ${
                isActive
                    ? "bg-blue-600 text-white"
                    : `${isDark ? 'bg-gray-700 text-gray-300 hover:bg-gray-650' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`
            }`}
            onClick={onClick}
        >
            {children}
        </button>
    );
};

const TableHeader: React.FC<TableHeaderProps> = ({ column, sortConfig, onSort }) => {
    const { actualTheme } = useTheme();
    const isDark = actualTheme === 'dark';

    return (
        <th
            onClick={() => onSort(column.key)}
            className={`px-4 py-3 text-left text-xs font-medium uppercase tracking-wider cursor-pointer transition-colors ${
                sortConfig.key === column.key
                    ? (isDark ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-gray-500')
                    : (isDark ? 'text-gray-400 hover:bg-gray-700' : 'text-gray-500 hover:bg-gray-100')
            }`}
        >
            <div className="flex items-center space-x-1">
                <span>{column.label}</span>
                <FontAwesomeIcon
                    icon={
                        sortConfig.key === column.key
                            ? sortConfig.direction === "asc" ? faSortUp : faSortDown
                            : faSort
                    }
                    className="text-xs"
                />
            </div>
        </th>
    );
};

const UpdateControl: React.FC<UpdateControlProps> = ({
                                                         updateInterval,
                                                         setUpdateInterval,
                                                         isPaused,
                                                         setIsPaused,
                                                         lastUpdateTime
                                                     }) => {
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    return (
        <div className={`flex flex-wrap items-center gap-4 p-3 rounded-lg ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}>
            {/* 更新频率 */}
            <div className="flex items-center space-x-2">
                <FontAwesomeIcon icon={faClock} className={isDark ? 'text-gray-400' : 'text-gray-500'} />
                {<span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('statistics.update_interval')}</span>}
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

            {/* 暂停/恢复按钮 */}
            <button
                onClick={() => setIsPaused(!isPaused)}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                    isPaused
                        ? "bg-green-100 text-green-700 hover:bg-green-200"
                        : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                }`}
            >
                <FontAwesomeIcon icon={isPaused ? faPlay : faPause} className="mr-1" />
                {isPaused ? t('statistics.resume') : t('statistics.pause')}
            </button>

            {/* 更新資料按钮 */}
            <button
                onClick={() => window.location.reload()}
                className="px-3 py-1 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors flex items-center space-x-1"
            >
                <FontAwesomeIcon icon={faRefresh} className="text-xs" />
                <span>{t('statistics.update')}</span>
            </button>

            {/* 最后更新时间 */}
            {lastUpdateTime && (
                <div className={`text-xs ml-auto ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                    {t('statistics.last_update', { time: lastUpdateTime.toLocaleTimeString() })}
                </div>
            )}
        </div>
    );
};

const ControlPanel: React.FC<ControlPanelProps> = ({
                                                       isIPv6, setIsIPv6,
                                                       direction, setDirection,
                                                       trafficType, setTrafficType,
                                                       timeRange, setTimeRange,
                                                       searchTerm, setSearchTerm,
                                                       updateInterval, setUpdateInterval,
                                                       isPaused, setIsPaused,
                                                       lastUpdateTime
                                                   }) => {
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    return (
        <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-lg shadow-md p-6 mb-6 space-y-4 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
        >
            {/* 更新控制 */}
            <UpdateControl
                updateInterval={updateInterval}
                setUpdateInterval={setUpdateInterval}
                isPaused={isPaused}
                setIsPaused={setIsPaused}
                lastUpdateTime={lastUpdateTime}
            />

            <div className="flex flex-wrap items-center gap-4">
                {/* 搜索框 */}
                <div className="flex-1 min-w-64">
                    <div className="relative">
                        <FontAwesomeIcon
                            icon={faSearch}
                            className={`absolute left-2.5 top-1/2 transform -translate-y-1/2 text-sm ${isDark ? 'text-gray-400' : 'text-gray-400'}`}
                        />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder={t('statistics.search_ip')}
                            className={`w-full pl-8 pr-3 py-1 text-sm border rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 ${
                                isDark ? 'bg-gray-700 border-gray-500 text-gray-300 placeholder-gray-400' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'
                            }`}
                        />
                    </div>
                </div>

                {/* IP Version Selection */}
                <div className="flex items-center space-x-2">
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('statistics.ip_version')}</span>
                    <div className="flex space-x-1">
                        <ToggleButton
                            isActive={!isIPv6}
                            onClick={() => setIsIPv6(false)}
                        >
                            IPv4
                        </ToggleButton>
                        <ToggleButton
                            isActive={isIPv6}
                            onClick={() => setIsIPv6(true)}
                        >
                            IPv6
                        </ToggleButton>
                    </div>
                </div>

                {/* 流量方向 */}
                <div className="flex items-center space-x-2">
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('statistics.direction')}</span>
                    <div className="flex space-x-1">
                        <ToggleButton
                            isActive={direction === "ingress"}
                            onClick={() => setDirection("ingress")}
                        >
                            Ingress
                        </ToggleButton>
                        <ToggleButton
                            isActive={direction === "egress"}
                            onClick={() => setDirection("egress")}
                        >
                            Egress
                        </ToggleButton>
                    </div>
                </div>

                {/* 流量類型 */}
                <div className="flex items-center space-x-2">
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('statistics.traffic_type')}</span>
                    <div className="flex space-x-1">
                        <ToggleButton
                            isActive={trafficType === "source"}
                            onClick={() => setTrafficType("source")}
                        >
                            Source
                        </ToggleButton>
                        <ToggleButton
                            isActive={trafficType === "destination"}
                            onClick={() => setTrafficType("destination")}
                        >
                            Destination
                        </ToggleButton>
                    </div>
                </div>

                {/* 時間範圍 */}
                <div className="flex items-center space-x-2">
                    <span className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{t('statistics.time')}</span>
                    <div className="flex space-x-1">
                        {TIME_RANGES.map((range) => (
                            <ToggleButton
                                key={range}
                                isActive={timeRange === range}
                                onClick={() => setTimeRange(range)}
                            >
                                {range}
                            </ToggleButton>
                        ))}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

const DataTable: React.FC<DataTableProps> = ({ data, sortConfig, handleSort, bootTime, isUpdating }) => {
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    const columns = [
        { key: "ip", label: t('statistics.col_ip') },
        { key: "geo", label: t('statistics.col_location') },
        { key: "bytes", label: t('statistics.col_bytes') },
        { key: "packets", label: t('statistics.col_packets') },
        { key: "last_seen", label: t('statistics.col_last_seen') }
    ];

    const formatGeoLocation = (geo: any) => {
        if (!geo) {
            return (
                <span className={`text-sm px-2 py-1 rounded font-medium ${
                    isDark ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-700'
                }`}>
                    Unknown
                </span>
            );
        }

        return (
            <div className="flex items-center space-x-2">
                <span className={`text-sm px-2 py-1 rounded font-medium ${
                    isDark ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-700'
                }`}>
                    {geo.country_code || 'Unknown'}
                </span>
            </div>
        );
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-lg shadow-md overflow-hidden ${isDark ? 'bg-gray-600' : 'bg-white'}`}
        >
            {/* 表格容器 - 设置最大高度和滚动 */}
            <div className="max-h-[600px] overflow-y-auto">
                <table className={`min-w-full divide-y ${isDark ? 'divide-gray-700' : 'divide-gray-200'}`}>
                    {/* 固定表头 */}
                    <thead className={`sticky top-0 z-10 ${isDark ? 'bg-gray-700' : 'bg-gray-50'}`}>
                    <tr>
                        {columns.map((column) => (
                            <TableHeader
                                key={column.key}
                                column={column}
                                sortConfig={sortConfig}
                                onSort={handleSort}
                            />
                        ))}
                    </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'bg-gray-600 divide-gray-700' : 'bg-white divide-gray-200'}`}>
                    {data.map((row, index) => (
                        <motion.tr
                            key={`${row.ip}-${index}`}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: Math.min(index * 0.01, 0.5) }}
                            className={`transition-colors ${isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-50'}`}
                        >
                            <td className={`px-4 py-3 whitespace-nowrap text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                                {row.ip}
                            </td>
                            <td className="px-4 py-3 text-sm">
                                {formatGeoLocation(row.geo)}
                            </td>
                            <td className={`px-4 py-3 whitespace-nowrap text-sm ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                                {formatBytes(row.bytes)}
                            </td>
                            <td className={`px-4 py-3 whitespace-nowrap text-sm ${isDark ? 'text-gray-300' : 'text-gray-900'}`}>
                                {row.packets.toLocaleString()}
                            </td>
                            <td className={`px-4 py-3 whitespace-nowrap text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                                {formatTimestamp(row.last_seen, bootTime)}
                            </td>
                        </motion.tr>
                    ))}
                    </tbody>
                </table>
            </div>

            {/* 資料条数显示 */}
            {data.length > 0 && (
                <div className={`px-4 py-2 border-t ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-gray-50 border-gray-200'}`}>
                    <div className={`flex justify-between items-center text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                        <span>{t('statistics.showing_records', { count: data.length })}</span>
                    </div>
                </div>
            )}
        </motion.div>
    );
};

const NoDataState: React.FC<NoDataStateProps> = ({ isSearchFiltered }) => {
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`rounded-lg shadow-md p-12 text-center ${isDark ? 'bg-gray-600' : 'bg-white'}`}
        >
            <FontAwesomeIcon icon={faInfoCircle} className={`text-6xl mb-4 ${isDark ? 'text-gray-500' : 'text-gray-300'}`} />
            {isSearchFiltered ? (
                <>
                    <h3 className={`text-xl font-semibold mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{t('statistics.no_match')}</h3>
                    <p className={isDark ? 'text-gray-400' : 'text-gray-500'}>{t('statistics.no_match_desc')}</p>
                </>
            ) : (
                <>
                    <h3 className={`text-xl font-semibold mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>{t('statistics.no_data')}</h3>
                    <p className={isDark ? 'text-gray-400' : 'text-gray-500'}>{t('statistics.no_data_desc')}</p>
                </>
            )}
        </motion.div>
    );
};

const StatsOverview: React.FC<StatsOverviewProps> = ({ data, isIPv6, direction, trafficType }) => {
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    const totalBytes = data.reduce((sum, item) => sum + item.bytes, 0);
    const totalPackets = data.reduce((sum, item) => sum + item.packets, 0);
    const uniqueIPs = new Set(
        data.map(item => {
            // 移除端口部分，只保留IP
            if (item.ip.includes('[') && item.ip.includes(']:')) {
                // IPv6: [ip]:port -> ip
                return item.ip.split(']:')[0] + ']';
            } else if (item.ip.includes(':') && !item.ip.includes('[')) {
                // IPv4: ip:port -> ip
                return item.ip.split(':').slice(0, -1).join(':');
            }
            return item.ip;
        })
    ).size;

    const stats = [
        {
            title: t('statistics.total_traffic'),
            value: formatBytes(totalBytes),
            icon: faNetworkWired,
            color: 'bg-blue-500'
        },
        {
            title: t('statistics.total_packets'),
            value: totalPackets.toLocaleString(),
            icon: faChartBar,
            color: 'bg-green-500'
        },
        {
            title: t('statistics.unique_ips'),
            value: uniqueIPs.toLocaleString(),
            icon: faGlobe,
            color: 'bg-purple-500'
        }
    ];

    return (
        <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6"
        >
            {stats.map((stat, index) => (
                <motion.div
                    key={stat.title}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className={`rounded-lg shadow-md p-6 ${isDark ? 'bg-gray-600' : 'bg-white'}`}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className={`text-sm font-medium mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                                {stat.title}
                            </p>
                            <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
                                {stat.value}
                            </p>
                        </div>
                        <div className={`${stat.color} p-3 rounded-lg`}>
                            <FontAwesomeIcon
                                icon={stat.icon}
                                className="text-white text-xl"
                            />
                        </div>
                    </div>
                </motion.div>
            ))}
        </motion.div>
    );
};

// 主要統計組件
const Statistics: React.FC = () => {
    const { bootTime, getFlowStream, updateFlowSubscription } = useContext(WebsocketContext);
    const { actualTheme } = useTheme();
    const { t } = useTranslation();
    const isDark = actualTheme === 'dark';

    // 狀態管理
    const [isIPv6, setIsIPv6] = useState(false);
    const [trafficType, setTrafficType] = useState("source");
    const [direction, setDirection] = useState("ingress");
    const [timeRange, setTimeRange] = useState("1min");
    const [sortConfig, setSortConfig] = useState({ key: null, direction: "desc" });
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [flowData, setFlowData] = useState<any>({});
    const [error, setError] = useState<string | null>(null);

    // 更新控制狀態
    const [updateInterval, setUpdateInterval] = useState(3000);
    const [isPaused, setIsPaused] = useState(false);
    const [lastUpdateTime, setLastUpdateTime] = useState<Date | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);

    // 用於存儲最新資料和控制更新的 refs
    const latestDataRef = useRef<any>({});
    const lastUpdateRef = useRef<number>(0);
    const updateIntervalRef = useRef<number>(updateInterval);
    const isPausedRef = useRef<boolean>(isPaused);

    // 同步 refs 與 state
    useEffect(() => {
        updateIntervalRef.current = updateInterval;
    }, [updateInterval]);

    useEffect(() => {
        isPausedRef.current = isPaused;
    }, [isPaused]);

    // 解析流量資料 - 使用 useCallback 保持穩定引用
    const parseFlowData = useCallback((rawData: any): any => {
        try {
            if (typeof rawData === 'object' && rawData !== null) {
                return rawData;
            }
            return JSON.parse(rawData);
        } catch (error) {
            console.error("Error parsing flow data:", error);
            return {};
        }
    }, []);

    // 處理 WebSocket 資料 - 使用 useCallback 保持穩定引用
    const processWebSocketData = useCallback((results: any[]) => {
        const validResults = results.filter(result => result !== null);
        if (validResults.length === 0) return;

        const newData: any = {};
        validResults.forEach(result => {
            if (!result) return;
            const { key, protocol, data } = result;
            if (!newData[key]) {
                newData[key] = {};
            }
            newData[key][protocol] = data;
        });

        if (Object.keys(newData).length > 0) {
            latestDataRef.current = newData;

            // 根據當前狀態決定是否立即更新 UI
            const now = Date.now();
            const currentUpdateInterval = updateIntervalRef.current;
            const currentIsPaused = isPausedRef.current;

            const shouldUpdate = !currentIsPaused &&
                (currentUpdateInterval === 0 || (now - lastUpdateRef.current) >= currentUpdateInterval);

            if (shouldUpdate) {
                setIsUpdating(true);
                setFlowData(newData);
                setLastUpdateTime(new Date());
                lastUpdateRef.current = now;
                setTimeout(() => setIsUpdating(false), 300);
            }
        }
    }, []);

    // Update flow subscription when direction changes
    useEffect(() => {
        const directionMap: Record<string, 'ingress' | 'egress'> = { ingress: 'ingress', egress: 'egress' };
        const windowMap: Record<string, number> = { '1min': 60, '10min': 600, '1hour': 3600 };
        updateFlowSubscription({
            direction: directionMap[direction],
            window_secs: windowMap[timeRange] || 60,
            interval_secs: Math.max(1, Math.floor(updateInterval / 1000)) || 5,
        });
    }, [direction, timeRange, updateInterval, updateFlowSubscription]);

    useEffect(() => {
        setError(null);
        setIsLoading(true);

        const subscription = getFlowStream().subscribe({
            next: (flows: any) => {
                if (!flows || !Array.isArray(flows)) return;

                // Convert FlowStatsEntry[] to the old keyed format for compatibility
                // Build data keyed by direction_trafficType_timeRange → protocol → { ip: details }
                const newData: any = {};
                const key = `${direction}_${trafficType}_${timeRange}`;
                const protocol = isIPv6 ? 'ipv6' : 'ipv4';
                if (!newData[key]) newData[key] = {};

                const ipMap: Record<string, any> = {};
                flows.forEach((flow: any) => {
                    // Use src_ip for source, dst_ip for destination
                    const ip = trafficType === 'source'
                        ? `${flow.src_ip}:${flow.src_port}`
                        : `${flow.dst_ip}:${flow.dst_port}`;

                    if (!ipMap[ip]) {
                        ipMap[ip] = { bytes: 0, packets: 0, last_seen: flow.last_seen_us || 0 };
                    }
                    ipMap[ip].bytes += (flow.fwd_bytes || 0) + (flow.bwd_bytes || 0);
                    ipMap[ip].packets += (flow.fwd_packets || 0) + (flow.bwd_packets || 0);
                    if (flow.last_seen_us > ipMap[ip].last_seen) {
                        ipMap[ip].last_seen = flow.last_seen_us;
                    }
                });

                newData[key][protocol] = ipMap;
                latestDataRef.current = { ...latestDataRef.current, ...newData };

                // Throttled UI update
                const now = Date.now();
                const shouldUpdate = !isPausedRef.current &&
                    (updateIntervalRef.current === 0 || (now - lastUpdateRef.current) >= updateIntervalRef.current);

                if (shouldUpdate) {
                    setIsUpdating(true);
                    setFlowData({ ...latestDataRef.current });
                    setLastUpdateTime(new Date());
                    lastUpdateRef.current = now;
                    setTimeout(() => setIsUpdating(false), 300);
                }

                setIsLoading(false);
            },
            error: (err) => {
                console.error("Flow stream error:", err);
                setError("WebSocket connection error");
                setIsLoading(false);
            }
        });

        return () => subscription.unsubscribe();
    }, [getFlowStream, direction, trafficType, timeRange, isIPv6]);

    useEffect(() => {
        if (!isPaused && Object.keys(latestDataRef.current).length > 0) {
            // 恢復時立即更新一次
            setFlowData(latestDataRef.current);
            setLastUpdateTime(new Date());
            lastUpdateRef.current = Date.now();
        }
    }, [isPaused]);

    useEffect(() => {
        // 即時模式或暫停時不需要定時器
        if (updateInterval === 0 || isPaused) {
            return;
        }

        const intervalId = setInterval(() => {
            const now = Date.now();
            if (Object.keys(latestDataRef.current).length > 0 &&
                (now - lastUpdateRef.current) >= updateInterval &&
                !isPausedRef.current) {
                setIsUpdating(true);
                setFlowData(latestDataRef.current);
                setLastUpdateTime(new Date());
                lastUpdateRef.current = now;
                setTimeout(() => setIsUpdating(false), 300);
            }
        }, Math.min(updateInterval / 4, 1000)); // 檢查頻率為更新間隔的 1/4，最少 1 秒

        return () => clearInterval(intervalId);
    }, [updateInterval, isPaused]);

    // 提取當前選擇的資料
    const parseCurrentData = useCallback(() => {
        const key = `${direction}_${trafficType}_${timeRange}`;
        const protocol = isIPv6 ? "ipv6" : "ipv4";
        const data = flowData[key]?.[protocol];

        if (!data) return null;

        return Object.entries(data).map(([ip, details]: [string, any]) => ({
            ip,
            bytes: details.bytes || 0,
            geo: details.geo || null,
            packets: details.packets || 0,
            last_seen: details.last_seen || 0,
        }));
    }, [flowData, direction, trafficType, timeRange, isIPv6]);

    // 排序和過濾資料
    const sortedData = useMemo(() => {
        const data = parseCurrentData();
        if (!data) return null;

        if (!sortConfig.key) {
            if (searchTerm.trim()) {
                return data.filter((row) =>
                    row.ip.toLowerCase().includes(searchTerm.trim().toLowerCase())
                );
            }
            return data;
        }

        // 排序
        const sortedData = [...data].sort((a, b) => {
            let valA = a[sortConfig.key as keyof typeof a];
            let valB = b[sortConfig.key as keyof typeof b];

            if (sortConfig.key === "ip") {
                valA = getIPSortValue(valA as string, isIPv6);
                valB = getIPSortValue(valB as string, isIPv6);
            }

            if (valA < valB) {
                return sortConfig.direction === "asc" ? -1 : 1;
            }
            if (valA > valB) {
                return sortConfig.direction === "asc" ? 1 : -1;
            }
            return 0;
        });

        // 過濾
        if (searchTerm.trim()) {
            return sortedData.filter((row) =>
                row.ip.toLowerCase().includes(searchTerm.trim().toLowerCase())
            );
        }

        return sortedData;
    }, [parseCurrentData, sortConfig, searchTerm, isIPv6]);

    // 檢查是否由於搜索而過濾
    const isSearchFiltered = useMemo(() => {
        return searchTerm.trim() !== "" && parseCurrentData() !== null;
    }, [searchTerm, parseCurrentData]);

    // ============ 事件處理函數 ============

    // 處理排序
    const handleSort = useCallback((key: string) => {
        setSortConfig(prevConfig => {
            const direction = prevConfig.key === key && prevConfig.direction === "asc" ? "desc" : "asc";
            return { key, direction };
        });
    }, []);

    // 搜索處理
    const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(e.target.value);
    }, []);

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
        );
    }

    if (error) {
        return (
            <>
                <Head>
                    <title>NetGuardia</title>
                </Head>
                <Layout>
                    <div className="flex items-center justify-center min-h-[60vh]">
                        <div className="text-center">
                            <div className="text-red-500 text-6xl mb-4">⚠️</div>
                            <h2 className={`text-2xl font-bold mb-2 ${isDark ? 'text-gray-300' : 'text-gray-800'}`}>{t('statistics.loading_error')}</h2>
                            <p className={`mb-4 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{error}</p>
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
        );
    }

    return (
        <>
            <Head>
                <title>NetGuardia</title>
                <meta name="description" content="NetGuardia Network Traffic Statistics" />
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
                            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('statistics.title')}</h1>
                            <p className={isDark ? 'text-gray-400' : 'text-gray-600'}>
                                {t('statistics.subtitle')}
                            </p>
                        </div>
                    </div>
                </motion.div>

                {/* 控制面板 */}
                <ControlPanel
                    isIPv6={isIPv6}
                    setIsIPv6={setIsIPv6}
                    direction={direction}
                    setDirection={setDirection}
                    trafficType={trafficType}
                    setTrafficType={setTrafficType}
                    timeRange={timeRange}
                    setTimeRange={setTimeRange}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    updateInterval={updateInterval}
                    setUpdateInterval={setUpdateInterval}
                    isPaused={isPaused}
                    setIsPaused={setIsPaused}
                    lastUpdateTime={lastUpdateTime}
                />

                {/* 統計概覽 */}
                {sortedData && sortedData.length > 0 && (
                    <StatsOverview
                        data={sortedData}
                        isIPv6={isIPv6}
                        direction={direction}
                        trafficType={trafficType}
                    />
                )}

                {/* 資料表格 */}
                <div className="mb-8">
                    {sortedData === null ? (
                        <NoDataState isSearchFiltered={false} />
                    ) : sortedData.length === 0 ? (
                        <NoDataState isSearchFiltered={isSearchFiltered} />
                    ) : (
                        <DataTable
                            data={sortedData}
                            sortConfig={sortConfig}
                            handleSort={handleSort}
                            bootTime={bootTime}
                            isUpdating={isUpdating}
                        />
                    )}
                </div>
            </Layout>
        </>
    );
};

export default Statistics;