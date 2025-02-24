import React, { useContext, useState, useEffect, useRef } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler,  // 添加 Filler
} from "chart.js";

import { Line } from "react-chartjs-2";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Dashboard.css";

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler  // 添加 Filler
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

const capitalizeWords = (str) => {
    return str
        .split(' ')  // 以空格分開每個單詞
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())  // 將每個單詞的首字母大寫
        .join(' ');  // 合併回來
};

const Dashboard = () => {
    const { webSocketData } = useContext(WebsocketContext);
    const updateInterval = useRef(null);
    const [isLoading, setIsLoading] = useState(true);

    const [trendDataIPv4, setTrendDataIPv4] = useState({
        ingress: { source: [], destination: [] },
        egress: { source: [], destination: [] },
    });

    const [trendDataIPv6, setTrendDataIPv6] = useState({
        ingress: { source: [], destination: [] },
        egress: { source: [], destination: [] },
    });

    const [throughputIPv4, setThroughputIPv4] = useState({
        ingress: { source: 0, destination: 0 },
        egress: { source: 0, destination: 0 },
    });

    const [throughputIPv6, setThroughputIPv6] = useState({
        ingress: { source: 0, destination: 0 },
        egress: { source: 0, destination: 0 },
    });

    // 計算吞吐量
    const calculateThroughput = (data, ipVersion, trafficType, direction) => {
        if (!data) return 0;
        const key = `${ipVersion}_${trafficType}_${direction}_1hour`;
        const connections = data[key] || {};
        let totalBytes = 0;

        for (const connection in connections) {
            const connectionData = connections[connection];
            if (connectionData && typeof connectionData.bytes === "number") {
                totalBytes += connectionData.bytes;
            }
        }
        return totalBytes;
    };

    useEffect(() => {
        setIsLoading(true);

        if (webSocketData) {
            setIsLoading(false);

            if (!updateInterval.current) {
                updateInterval.current = setInterval(() => {
                    const updatedThroughputIPv4 = {
                        ingress: {
                            source: calculateThroughput(webSocketData, "ipv4", "ingress", "source"),
                            destination: calculateThroughput(webSocketData, "ipv4", "ingress", "destination"),
                        },
                        egress: {
                            source: calculateThroughput(webSocketData, "ipv4", "egress", "source"),
                            destination: calculateThroughput(webSocketData, "ipv4", "egress", "destination"),
                        },
                    };

                    const updatedThroughputIPv6 = {
                        ingress: {
                            source: calculateThroughput(webSocketData, "ipv6", "ingress", "source"),
                            destination: calculateThroughput(webSocketData, "ipv6", "ingress", "destination"),
                        },
                        egress: {
                            source: calculateThroughput(webSocketData, "ipv6", "egress", "source"),
                            destination: calculateThroughput(webSocketData, "ipv6", "egress", "destination"),
                        },
                    };

                    setThroughputIPv4(updatedThroughputIPv4);
                    setThroughputIPv6(updatedThroughputIPv6);

                    const currentTime = new Date().toLocaleTimeString();

                    setTrendDataIPv4((prev) => ({
                        ingress: {
                            source: [...prev.ingress.source.slice(-9), { time: currentTime, value: updatedThroughputIPv4.ingress.source / (1024 * 1024) }],
                            destination: [...prev.ingress.destination.slice(-9), { time: currentTime, value: updatedThroughputIPv4.ingress.destination / (1024 * 1024) }],
                        },
                        egress: {
                            source: [...prev.egress.source.slice(-9), { time: currentTime, value: updatedThroughputIPv4.egress.source / (1024 * 1024) }],
                            destination: [...prev.egress.destination.slice(-9), { time: currentTime, value: updatedThroughputIPv4.egress.destination / (1024 * 1024) }],
                        },
                    }));

                    setTrendDataIPv6((prev) => ({
                        ingress: {
                            source: [...prev.ingress.source.slice(-9), { time: currentTime, value: updatedThroughputIPv6.ingress.source / (1024 * 1024) }],
                            destination: [...prev.ingress.destination.slice(-9), { time: currentTime, value: updatedThroughputIPv6.ingress.destination / (1024 * 1024) }],
                        },
                        egress: {
                            source: [...prev.egress.source.slice(-9), { time: currentTime, value: updatedThroughputIPv6.egress.source / (1024 * 1024) }],
                            destination: [...prev.egress.destination.slice(-9), { time: currentTime, value: updatedThroughputIPv6.egress.destination / (1024 * 1024) }],
                        },
                    }));
                }, 100);
            }
        }

        return () => {
            if (updateInterval.current) {
                clearInterval(updateInterval.current);
                updateInterval.current = null;
            }
        };
    }, [webSocketData]);

    // 根據趨勢數據創建圖表數據
    const createChartData = (trendData, labelPrefix) => ({
        labels: trendData.ingress.source.map((point) => point.time) || [],
        datasets: [
            {
                label: `${labelPrefix} Ingress Source (MB)`,
                data: trendData.ingress.source.map((point) => point.value) || [],
                borderColor: "rgba(75,192,192,1)",
                backgroundColor: "rgba(75,192,192,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: `${labelPrefix} Ingress Destination (MB)`,
                data: trendData.ingress.destination.map((point) => point.value) || [],
                borderColor: "rgba(54,162,235,1)",
                backgroundColor: "rgba(54,162,235,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: `${labelPrefix} Egress Source (MB)`,
                data: trendData.egress.source.map((point) => point.value) || [],
                borderColor: "rgba(255,99,132,1)",
                backgroundColor: "rgba(255,99,132,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: `${labelPrefix} Egress Destination (MB)`,
                data: trendData.egress.destination.map((point) => point.value) || [],
                borderColor: "rgba(255,206,86,1)",
                backgroundColor: "rgba(255,206,86,0.2)",
                fill: true,
                tension: 0.4,
            },
        ],
    });

    // IPv4 和 IPv6 圖表數據
    const ipv4ChartData = createChartData(trendDataIPv4, "IPv4");
    const ipv6ChartData = createChartData(trendDataIPv6, "IPv6");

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
                        {["ingress", "egress"].map((trafficType) =>
                            ["source", "destination"].map((direction) => (
                                <div className="stat-card" key={`${trafficType}-${direction}`}>
                                    <h3>IPv4 {capitalizeWords(`${trafficType} ${direction}`)}</h3>
                                    <p>{formatBytes(throughputIPv4[trafficType][direction])}</p>
                                    <h3>IPv6 {capitalizeWords(`${trafficType} ${direction}`)}</h3>
                                    <p>{formatBytes(throughputIPv6[trafficType][direction])}</p>
                                </div>
                            ))
                        )}
                    </div>
                    <div className="chart-wrapper">
                        <div className="chart-container">
                            <h2>IPv4 Network Usage Trend</h2>
                            <Line data={ipv4ChartData} options={chartOptions} />
                        </div>
                        <div className="chart-container">
                            <h2>IPv6 Network Usage Trend</h2>
                            <Line data={ipv6ChartData} options={chartOptions} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Dashboard;
