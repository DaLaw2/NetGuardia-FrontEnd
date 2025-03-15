import React, { useContext, useState, useEffect, useCallback, useMemo } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import "../styles/Statistics.css";
import { combineLatest, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

// 常量定義，移到頂層
const TRAFFIC_TYPES = ["source", "destination"];
const DIRECTIONS = ["ingress", "egress"];
const TIME_RANGES = ["1min", "10min", "1hour"];

// 將格式化時間戳的函數獨立出來
const formatTimestamp = (timestamp) => {
    if (!timestamp) return "Loading...";
    const date = new Date(Number(timestamp) / 1e6);
    date.setHours(date.getHours() + 8);
    return date.toISOString().replace("T", " ").split(".")[0];
};

// 解析 WebSocket 數據的輔助函數
const parseFlowData = (rawData) => {
    try {
        // 如果數據已經是對象，直接返回
        if (typeof rawData === 'object' && rawData !== null) {
            return rawData;
        }
        // 嘗試解析 JSON 字符串
        return JSON.parse(rawData);
    } catch (error) {
        console.error("Error parsing flow data:", error);
        return {};
    }
};

// 移除載入動畫組件

// 按鈕組件，減少重複代碼
const ToggleButton = ({ isActive, onClick, children, className }) => (
    <button
        className={`${className} ${isActive ? "active" : ""}`}
        onClick={onClick}
    >
        {children}
    </button>
);

// 表頭組件，簡化表格代碼
const TableHeader = ({ column, sortConfig, onSort }) => (
    <th
        onClick={() => onSort(column.key)}
        className={
            sortConfig.key === column.key
                ? sortConfig.direction === "asc"
                    ? "sorted-asc"
                    : "sorted-desc"
                : ""
        }
    >
        {column.label}
    </th>
);

// 頁面標題組件
const PageHeader = () => (
    <div className="page-header">
        <h1 className="page-title">Network Traffic Statistics</h1>
        <p className="page-subtitle">Monitor and analyze network traffic data</p>
    </div>
);

// 控制面板組件
const ControlPanel = ({
                          isIPv6, setIsIPv6,
                          direction, setDirection,
                          trafficType, setTrafficType,
                          timeRange, setTimeRange,
                          searchTerm, setSearchTerm
                      }) => {
    return (
        <div className="traffic-type-container">
            <div className="search-box">
                <input
                    id="search"
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search IP address..."
                    aria-label="Search by IP address"
                />
            </div>
            <div className="group-container">
                <ToggleButton
                    isActive={!isIPv6}
                    onClick={() => setIsIPv6(false)}
                    className="traffic-btn-ipv4"
                >
                    IPv4
                </ToggleButton>
                <ToggleButton
                    isActive={isIPv6}
                    onClick={() => setIsIPv6(true)}
                    className="traffic-btn-ipv6"
                >
                    IPv6
                </ToggleButton>
            </div>
            <div className="group-container">
                {DIRECTIONS.map((dir) => (
                    <ToggleButton
                        key={dir}
                        isActive={direction === dir}
                        onClick={() => setDirection(dir)}
                        className="traffic-btn"
                    >
                        {dir === "ingress" ? "Ingress" : "Egress"}
                    </ToggleButton>
                ))}
            </div>
            <div className="group-container">
                {TRAFFIC_TYPES.map((type) => (
                    <ToggleButton
                        key={type}
                        isActive={trafficType === type}
                        onClick={() => setTrafficType(type)}
                        className="traffic-btn"
                    >
                        {type === "source" ? "Source" : "Destination"}
                    </ToggleButton>
                ))}
            </div>
            <div className="group-container">
                {TIME_RANGES.map((range) => (
                    <ToggleButton
                        key={range}
                        isActive={timeRange === range}
                        onClick={() => setTimeRange(range)}
                        className="time-btn"
                    >
                        {range}
                    </ToggleButton>
                ))}
            </div>
        </div>
    );
};

// 資料表格組件
const DataTable = ({ data, sortConfig, handleSort, bootTime }) => {
    // 表格列定義
    const columns = [
        { key: "ip", label: "IP Address" },
        { key: "bytes", label: "Bytes" },
        { key: "packets", label: "Packets" },
        { key: "last_seen", label: "Last Seen (GMT+8)" }
    ];

    return (
        <div className="table-container">
            <table className="data-table">
                <thead>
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
                <tbody>
                {data.map((row, index) => (
                    <tr key={index}>
                        <td>{row.ip}</td>
                        <td>{row.bytes.toLocaleString()}</td>
                        <td>{row.packets.toLocaleString()}</td>
                        <td>
                            {bootTime
                                ? formatTimestamp(bootTime + row.last_seen)
                                : "Loading..."}
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
};

// 空數據狀態組件
const NoDataState = ({ isSearchFiltered }) => (
    <div className="no-data">
        {isSearchFiltered ? (
            <>
                <p>No results match your search criteria</p>
                <p>Try adjusting your search term</p>
            </>
        ) : (
            <>
                <p>No data found for the selected criteria</p>
                <p>Try changing the filters or time range</p>
            </>
        )}
    </div>
);

// 錯誤狀態組件
const ErrorState = ({ message }) => (
    <div className="error-message">
        <p>{message}</p>
        <button onClick={() => window.location.reload()}>
            Reload Page
        </button>
    </div>
);

// IP 地址排序輔助函數
const getIPSortValue = (ip, isIPv6) => {
    if (isIPv6) {
        const cleanIPv6 = ip.replace(/\[|\]|:[0-9]+/g, "");

        // 擴展 IPv6 地址
        const expandIPv6 = (ip) => {
            const parts = ip.split("::");
            const left = (parts[0] || "").split(":");
            const right = (parts[1] || "").split(":");
            const missingZeros = 8 - (left.length + right.length);
            const zeros = Array(missingZeros).fill("0");
            return [...left, ...zeros, ...right].map((part) => part || "0");
        };

        const expanded = expandIPv6(cleanIPv6);
        try {
            // 由於 BigInt 可能不被所有瀏覽器支持，添加錯誤處理
            const hexString = expanded.reduce((acc, part) => acc + part.padStart(4, "0"), "");
            return BigInt("0x" + hexString);
        } catch (error) {
            console.error("Error converting IPv6 to number:", error);
            return ip; // 回退到字符串比較
        }
    } else {
        // IPv4 轉換為數字
        try {
            return ip.split(".").reduce((acc, octet) => acc * 256 + parseInt(octet, 10), 0);
        } catch (error) {
            console.error("Error converting IPv4 to number:", error);
            return ip; // 回退到字符串比較
        }
    }
};

// 主組件
const Statistics = () => {
    const { bootTime, getIPv4FlowStream, getIPv6FlowStream } = useContext(WebsocketContext);
    const [isIPv6, setIsIPv6] = useState(false);
    const [trafficType, setTrafficType] = useState("source");
    const [direction, setDirection] = useState("ingress");
    const [timeRange, setTimeRange] = useState("1min");
    const [sortConfig, setSortConfig] = useState({ key: "ip", direction: "asc" });
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [flowData, setFlowData] = useState({});
    const [error, setError] = useState(null);

    // 提取當前選擇的數據
    const parseCurrentData = useCallback(() => {
        const key = `${direction}_${trafficType}_${timeRange}`;
        const protocol = isIPv6 ? "ipv6" : "ipv4";
        const data = flowData[key]?.[protocol];

        if (!data) return null;

        return Object.entries(data).map(([ip, details]) => ({
            ip,
            bytes: details.bytes || 0,
            packets: details.packets || 0,
            last_seen: details.last_seen || 0,
        }));
    }, [flowData, direction, trafficType, timeRange, isIPv6]);

    // 使用 useMemo 優化排序和過濾邏輯
    const sortedData = useMemo(() => {
        const data = parseCurrentData();
        if (!data) return null;

        // 創建一個數據副本以進行排序
        const sortedData = [...data];

        if (sortConfig.key) {
            sortedData.sort((a, b) => {
                let valA = a[sortConfig.key];
                let valB = b[sortConfig.key];

                if (sortConfig.key === "ip") {
                    valA = getIPSortValue(valA, isIPv6);
                    valB = getIPSortValue(valB, isIPv6);
                }

                // 使用通用比較邏輯，處理不同類型的值
                if (valA < valB) {
                    return sortConfig.direction === "asc" ? -1 : 1;
                }
                if (valA > valB) {
                    return sortConfig.direction === "asc" ? 1 : -1;
                }
                return 0;
            });
        }

        // 應用搜索過濾器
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

    // 處理排序
    const handleSort = useCallback((key) => {
        setSortConfig(prevConfig => {
            const direction = prevConfig.key === key && prevConfig.direction === "asc" ? "desc" : "asc";
            return { key, direction };
        });
    }, []);

    // 訂閱數據流
    useEffect(() => {
        if (!getIPv4FlowStream || !getIPv6FlowStream) {
            setError("WebSocket service unavailable");
            return;
        }

        setError(null);

        // 創建要訂閱的所有數據流配置
        const streamConfigs = [];
        DIRECTIONS.forEach(dir => {
            TRAFFIC_TYPES.forEach(type => {
                TIME_RANGES.forEach(range => {
                    streamConfigs.push({ dir, type, range, protocol: "ipv4" });
                    streamConfigs.push({ dir, type, range, protocol: "ipv6" });
                });
            });
        });

        // 創建所有數據流
        const streams = streamConfigs.map(config => {
            const { dir, type, range, protocol } = config;
            const getStream = protocol === "ipv4" ? getIPv4FlowStream : getIPv6FlowStream;

            return getStream(dir, type, range).pipe(
                map(rawData => ({
                    key: `${dir}_${type}_${range}`,
                    protocol,
                    data: parseFlowData(rawData)
                })),
                catchError(error => {
                    console.error(`Error in ${protocol} stream (${dir}, ${type}, ${range}):`, error);
                    setError(`Failed to load ${protocol} data for ${dir} ${type} ${range}`);
                    return of(null); // Return null without interrupting the stream
                })
            );
        });

        // 組合所有數據流
        const subscription = combineLatest(streams).subscribe(results => {
            const newData = {};

            results.filter(Boolean).forEach(result => {
                if (!result) return;

                const { key, protocol, data } = result;
                if (!newData[key]) {
                    newData[key] = {};
                }
                newData[key][protocol] = data;
            });

            if (Object.keys(newData).length > 0) {
                setFlowData(newData);
            }
        });

        // 清理訂閱
        return () => {
            subscription.unsubscribe();
        };
    }, [getIPv4FlowStream, getIPv6FlowStream]);

    // 不再需要檢查當前選擇的數據是否可用，因為我們已移除載入動畫

    // 渲染內容
    return (
        <div className="websocket-page">
            <PageHeader />

            {error && (
                <ErrorState message={error} />
            )}

            {!error && (
                <>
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
                    />

                    <div className="data-container">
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
                            />
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default Statistics;