import React, { useContext, useState, useEffect, useCallback } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from "chart.js";

import { Line } from "react-chartjs-2";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Dashboard.css";
import { combineLatest } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

// 格式化字節數
const formatBytes = (bytes) => {
    const units = ["KB", "MB", "GB", "TB"];
    if (bytes < 1024) return `${bytes} B`;
    let i = 0;
    let value = bytes / 1024;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${value.toFixed(2)} ${units[i]}`;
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

const Dashboard = () => {
    const { getIPv4FlowStream, getIPv6FlowStream } = useContext(WebsocketContext);
    const [isLoading, setIsLoading] = useState(true);
    const [networkData, setNetworkData] = useState({});

    // 簡化後只追蹤我們需要的流量數據
    const [trendDataIPv4, setTrendDataIPv4] = useState({
        ingressSource: [],
        egressSource: []
    });

    const [trendDataIPv6, setTrendDataIPv6] = useState({
        ingressSource: [],
        egressSource: []
    });

    const [trafficData, setTrafficData] = useState({
        ipv4: {
            ingressSource: 0,
            egressSource: 0
        },
        ipv6: {
            ingressSource: 0,
            egressSource: 0
        }
    });

    // 計算吞吐量 - 使用指定的資料集
    const calculateThroughput = useCallback((ipVersion, trafficType, direction, data = networkData) => {
        const key = `${trafficType}_${direction}`;
        const connections = data[key]?.[ipVersion] || {};
        let totalBytes = 0;

        for (const connection in connections) {
            const connectionData = connections[connection];
            if (connectionData && typeof connectionData.bytes === "number") {
                totalBytes += connectionData.bytes;
            }
        }
        return totalBytes;
    }, [networkData]);

    // 更新圖表和吞吐量數據
    const updateChartData = useCallback((newData = null) => {
        const dataToUse = newData || networkData;

        // 計算所需的流量數據
        const ipv4IngressSource = calculateThroughput("ipv4", "ingress", "source", dataToUse);
        const ipv4EgressSource = calculateThroughput("ipv4", "egress", "source", dataToUse);
        const ipv6IngressSource = calculateThroughput("ipv6", "ingress", "source", dataToUse);
        const ipv6EgressSource = calculateThroughput("ipv6", "egress", "source", dataToUse);

        // 更新流量數據狀態
        setTrafficData({
            ipv4: {
                ingressSource: ipv4IngressSource,
                egressSource: ipv4EgressSource
            },
            ipv6: {
                ingressSource: ipv6IngressSource,
                egressSource: ipv6EgressSource
            }
        });

        // 獲取當前時間
        const currentTime = new Date().toLocaleTimeString();

        // 更新 IPv4 趨勢數據
        setTrendDataIPv4(prev => ({
            ingressSource: [...prev.ingressSource.slice(-9), {
                time: currentTime,
                value: ipv4IngressSource / (1024 * 1024)
            }],
            egressSource: [...prev.egressSource.slice(-9), {
                time: currentTime,
                value: ipv4EgressSource / (1024 * 1024)
            }]
        }));

        // 更新 IPv6 趨勢數據
        setTrendDataIPv6(prev => ({
            ingressSource: [...prev.ingressSource.slice(-9), {
                time: currentTime,
                value: ipv6IngressSource / (1024 * 1024)
            }],
            egressSource: [...prev.egressSource.slice(-9), {
                time: currentTime,
                value: ipv6EgressSource / (1024 * 1024)
            }]
        }));
    }, [networkData, calculateThroughput]);

    // 使用 RxJS 訂閱流量數據
    useEffect(() => {
        if (!getIPv4FlowStream || !getIPv6FlowStream) {
            return;
        }

        // 我們只需要這四種流量數據的組合
        const flowConfigs = [
            { protocol: "ipv4", direction: "ingress", flowDirection: "source" },
            { protocol: "ipv4", direction: "egress", flowDirection: "source" },
            { protocol: "ipv6", direction: "ingress", flowDirection: "source" },
            { protocol: "ipv6", direction: "egress", flowDirection: "source" }
        ];

        // 獲取所需的數據流
        const streams = flowConfigs.map(config => {
            const { protocol, direction, flowDirection } = config;
            const getStream = protocol === "ipv4" ? getIPv4FlowStream : getIPv6FlowStream;

            // 獲取數據流並處理可能的錯誤
            return getStream(direction, flowDirection, "1hour").pipe(
                map(rawData => ({
                    key: `${direction}_${flowDirection}`,
                    protocol,
                    data: parseFlowData(rawData)
                })),
                catchError(error => {
                    console.error(`Error in ${protocol} ${direction} ${flowDirection} stream:`, error);
                    return [];
                })
            );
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

            if (Object.keys(newData).length === 0) {
                return; // 如果沒有有效數據，不更新
            }

            // 更新網絡數據狀態
            setNetworkData(prevData => {
                const updatedData = { ...prevData };

                // 合併新數據
                Object.entries(newData).forEach(([key, protocolData]) => {
                    if (!updatedData[key]) {
                        updatedData[key] = {};
                    }

                    // 合併每個協議的數據
                    Object.entries(protocolData).forEach(([protocol, data]) => {
                        updatedData[key][protocol] = data;
                    });
                });

                return updatedData;
            });

            // 設置加載完成
            setIsLoading(false);

            // 延遲更新圖表，確保 networkData 已更新
            setTimeout(() => updateChartData(), 0);
        });

        // 清理訂閱
        return () => {
            subscription.unsubscribe();
        };
    }, [getIPv4FlowStream, getIPv6FlowStream, updateChartData]);

    // 創建 IPv4 圖表數據
    const createIPv4ChartData = useCallback(() => ({
        labels: trendDataIPv4.ingressSource.map(point => point.time) || [],
        datasets: [
            {
                label: "IPv4 Source Traffic (MB)",
                data: trendDataIPv4.ingressSource.map(point => point.value) || [],
                borderColor: "rgba(75,192,192,1)",
                backgroundColor: "rgba(75,192,192,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv4 Destination Traffic (MB)",
                data: trendDataIPv4.egressSource.map(point => point.value) || [],
                borderColor: "rgba(255,99,132,1)",
                backgroundColor: "rgba(255,99,132,0.2)",
                fill: true,
                tension: 0.4,
            }
        ],
    }), [trendDataIPv4]);

    // 創建 IPv6 圖表數據
    const createIPv6ChartData = useCallback(() => ({
        labels: trendDataIPv6.ingressSource.map(point => point.time) || [],
        datasets: [
            {
                label: "IPv6 Source Traffic (MB)",
                data: trendDataIPv6.ingressSource.map(point => point.value) || [],
                borderColor: "rgba(54,162,235,1)",
                backgroundColor: "rgba(54,162,235,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv6 Destination Traffic (MB)",
                data: trendDataIPv6.egressSource.map(point => point.value) || [],
                borderColor: "rgba(255,206,86,1)",
                backgroundColor: "rgba(255,206,86,0.2)",
                fill: true,
                tension: 0.4,
            }
        ],
    }), [trendDataIPv6]);

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
            padding: {
                top: 10,
                left: 10,
                right: 10,
                bottom: 60,
            },
        },
        plugins: {
            legend: {
                position: "top",
            },
        },
        scales: {
            x: {
                title: {
                    display: true,
                    text: "",
                },
            },
            y: {
                title: {
                    display: true,
                    text: "",
                },
                beginAtZero: true,
                ticks: {
                    clip: true,
                },
            },
        },
    };

    return (
        <div className="dashboard">
            {isLoading ? (
                <LoadingSpinner />
            ) : (
                <>
                    <div className="stats-container">
                        <div className="stat-card">
                            <h3>IPv4 Source Traffic</h3>
                            <p>{formatBytes(trafficData.ipv4.ingressSource)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv4 Destination Traffic</h3>
                            <p>{formatBytes(trafficData.ipv4.egressSource)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Source Traffic</h3>
                            <p>{formatBytes(trafficData.ipv6.ingressSource)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Destination Traffic</h3>
                            <p>{formatBytes(trafficData.ipv6.egressSource)}</p>
                        </div>
                    </div>
                    <div className="chart-wrapper">
                        <div className="chart-container">
                            <h2>IPv4 Network Usage Trend</h2>
                            <Line data={createIPv4ChartData()} options={chartOptions} />
                        </div>
                        <div className="chart-container">
                            <h2>IPv6 Network Usage Trend</h2>
                            <Line data={createIPv6ChartData()} options={chartOptions} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Dashboard;