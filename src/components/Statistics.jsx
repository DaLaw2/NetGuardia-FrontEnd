import React, { useContext, useState, useEffect, useCallback } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Statistics.css";
import { combineLatest } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

const TrafficTypeButtons = ["source", "destination"];
const DirectionButtons = ["ingress", "egress"];
const TimeRanges = ["1min", "10min", "1hour"];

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

    const handleIPv4Click = () => {
        setIsIPv6(false);
    };

    const handleIPv6Click = () => {
        setIsIPv6(true);
    };

    const handleTrafficTypeChange = (type) => {
        setTrafficType(type);
    };

    const handleDirectionChange = (dir) => {
        setDirection(dir);
    };

    const handleTimeRangeChange = (range) => {
        setTimeRange(range);
    };

    // 提取當前選擇的數據
    const parseCurrentData = useCallback(() => {
        const key = `${direction}_${trafficType}_${timeRange}`;
        const protocol = isIPv6 ? "ipv6" : "ipv4";
        const data = flowData[key]?.[protocol];

        if (!data) return null;

        return Object.entries(data).map(([ip, details]) => ({
            ip,
            bytes: details.bytes,
            packets: details.packets,
            last_seen: details.last_seen,
        }));
    }, [flowData, direction, trafficType, timeRange, isIPv6]);

    // 根據排序配置和搜索詞排序數據
    const sortedData = useCallback(() => {
        const data = parseCurrentData();
        if (!data) return null;

        if (sortConfig.key) {
            data.sort((a, b) => {
                let valA = a[sortConfig.key];
                let valB = b[sortConfig.key];

                if (sortConfig.key === "ip") {
                    const ipToNumber = (ip) => {
                        return ip.split(".").reduce((acc, octet) => acc * 256 + parseInt(octet, 10), 0);
                    };

                    const ipv6ToNumber = (ip) => {
                        const cleanIPv6 = ip.replace(/\[|\]|:[0-9]+/g, "");

                        const expandIPv6 = (ip) => {
                            const parts = ip.split("::");
                            const left = (parts[0] || "").split(":");
                            const right = (parts[1] || "").split(":");
                            const missingZeros = 8 - (left.length + right.length);
                            const zeros = Array(missingZeros).fill("0");
                            return [...left, ...zeros, ...right].map((part) => part || "0");
                        };

                        const expanded = expandIPv6(cleanIPv6);
                        const hexString = expanded.reduce((acc, part) => acc + part.padStart(4, "0"), "");
                        return BigInt("0x" + hexString);
                    };

                    valA = isIPv6 ? ipv6ToNumber(valA) : ipToNumber(valA);
                    valB = isIPv6 ? ipv6ToNumber(valB) : ipToNumber(valB);
                }

                if (valA < valB) {
                    return sortConfig.direction === "asc" ? -1 : 1;
                }
                if (valA > valB) {
                    return sortConfig.direction === "asc" ? 1 : -1;
                }
                return 0;
            });
        }

        // Apply search filter directly using searchTerm
        if (searchTerm.trim()) {
            return data.filter((row) => row.ip.toLowerCase().includes(searchTerm.trim().toLowerCase()));
        }

        return data;
    }, [parseCurrentData, sortConfig, searchTerm, isIPv6]);

    const handleSort = (key) => {
        let direction = "asc";
        if (sortConfig.key === key && sortConfig.direction === "asc") {
            direction = "desc";
        }
        setSortConfig({ key, direction });
    };

    // 訂閱所有所需的數據流
    useEffect(() => {
        if (!getIPv4FlowStream || !getIPv6FlowStream) {
            return;
        }

        // 創建所有可能的數據流
        const streams = [];
        const streamConfigs = [];

        DirectionButtons.forEach(dir => {
            TrafficTypeButtons.forEach(type => {
                TimeRanges.forEach(range => {
                    // IPv4 數據流
                    streams.push(
                        getIPv4FlowStream(dir, type, range).pipe(
                            map(rawData => ({
                                key: `${dir}_${type}_${range}`,
                                protocol: "ipv4",
                                data: parseFlowData(rawData)
                            })),
                            catchError(error => {
                                console.error(`Error in IPv4 stream (${dir}, ${type}, ${range}):`, error);
                                return [];
                            })
                        )
                    );
                    streamConfigs.push({ dir, type, range, protocol: "ipv4" });

                    // IPv6 數據流
                    streams.push(
                        getIPv6FlowStream(dir, type, range).pipe(
                            map(rawData => ({
                                key: `${dir}_${type}_${range}`,
                                protocol: "ipv6",
                                data: parseFlowData(rawData)
                            })),
                            catchError(error => {
                                console.error(`Error in IPv6 stream (${dir}, ${type}, ${range}):`, error);
                                return [];
                            })
                        )
                    );
                    streamConfigs.push({ dir, type, range, protocol: "ipv6" });
                });
            });
        });

        // 組合所有數據流
        const subscription = combineLatest(streams).subscribe(results => {
            const newData = {};

            results.filter(Boolean).forEach(result => {
                const { key, protocol, data } = result;

                if (!newData[key]) {
                    newData[key] = {};
                }

                newData[key][protocol] = data;
            });

            if (Object.keys(newData).length > 0) {
                setFlowData(newData);
                setIsLoading(false);
            }
        });

        // 設置超時處理
        const timeout = setTimeout(() => {
            if (isLoading) {
                console.error("Failed to load data within timeout period");
            }
        }, 15000);

        // 清理訂閱
        return () => {
            subscription.unsubscribe();
            clearTimeout(timeout);
        };
    }, [getIPv4FlowStream, getIPv6FlowStream, isLoading]);

    // 檢查當前選擇的數據是否可用
    useEffect(() => {
        const currentKey = `${direction}_${trafficType}_${timeRange}`;
        const protocol = isIPv6 ? "ipv6" : "ipv4";

        // 如果當前選擇的數據不可用，設置加載狀態
        if (!flowData[currentKey] || !flowData[currentKey][protocol]) {
            setIsLoading(true);
        } else {
            setIsLoading(false);
        }
    }, [flowData, direction, trafficType, timeRange, isIPv6]);

    const data = sortedData();

    return (
        <div className="websocket-page">
            {isLoading && <LoadingSpinner />}
            {!isLoading && (
                <>
                    <div className="traffic-type-container">
                        <div className="search-box">
                            <input
                                id="search"
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Enter IP address"
                            />
                        </div>
                        <div className="group-container">
                            <button
                                className={`traffic-btn-ipv4 ${!isIPv6 ? "active" : ""}`}
                                onClick={handleIPv4Click}
                            >
                                IPv4
                            </button>
                            <button
                                className={`traffic-btn-ipv6 ${isIPv6 ? "active" : ""}`}
                                onClick={handleIPv6Click}
                            >
                                IPv6
                            </button>
                        </div>
                        <div className="group-container">
                            {DirectionButtons.map((dir) => (
                                <button
                                    key={dir}
                                    className={`traffic-btn ${direction === dir ? "active" : ""}`}
                                    onClick={() => handleDirectionChange(dir)}
                                >
                                    {dir === "ingress" ? "Ingress" : "Egress"}
                                </button>
                            ))}
                        </div>
                        <div className="group-container">
                            {TrafficTypeButtons.map((type) => (
                                <button
                                    key={type}
                                    className={`traffic-btn ${trafficType === type ? "active" : ""}`}
                                    onClick={() => handleTrafficTypeChange(type)}
                                >
                                    {type === "source" ? "Source" : "Destination"}
                                </button>
                            ))}
                        </div>
                        <div className="group-container">
                            {TimeRanges.map((range) => (
                                <button
                                    key={range}
                                    className={`time-btn ${timeRange === range ? "active" : ""}`}
                                    onClick={() => handleTimeRangeChange(range)}
                                >
                                    {range}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="data-container">
                        {data === null ? (
                            <p>No Found Data</p>
                        ) : (
                            <div className="table-container">
                                <table className="data-table">
                                    <thead>
                                    <tr>
                                        <th
                                            onClick={() => handleSort("ip")}
                                            className={
                                                sortConfig.key === "ip"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            IP address
                                        </th>
                                        <th
                                            onClick={() => handleSort("bytes")}
                                            className={
                                                sortConfig.key === "bytes"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Bytes
                                        </th>
                                        <th
                                            onClick={() => handleSort("packets")}
                                            className={
                                                sortConfig.key === "packets"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Packets
                                        </th>
                                        <th
                                            onClick={() => handleSort("last_seen")}
                                            className={
                                                sortConfig.key === "last_seen"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Last seen (GMT+8)
                                        </th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {data.map((row, index) => (
                                        <tr key={index}>
                                            <td>{row.ip}</td>
                                            <td>{row.bytes}</td>
                                            <td>{row.packets}</td>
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
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default Statistics;
