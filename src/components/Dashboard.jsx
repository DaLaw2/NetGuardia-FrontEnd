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
} from "chart.js";
import { Line } from "react-chartjs-2";
import { ManagementContext } from "../providers/ManagementProvider";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Dashboard.css";

// 注册 Chart.js 模块
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const Dashboard = () => {
    const { webSocketData } = useContext(ManagementContext);
    const [isLoading, setIsLoading] = useState(true);
    const [connectionCount, setConnectionCount] = useState(0);
    const [throughput, setThroughput] = useState(0);
    const [trendData, setTrendData] = useState([]);
    const [latencyData, setLatencyData] = useState([]);
    const updateInterval = useRef(null);

    // 初始化定时器和加载逻辑
    useEffect(() => {
        if (webSocketData) {
            setIsLoading(false); // 数据加载完成

            // 初始化定时器，定期更新图表数据
            if (!updateInterval.current) {
                updateInterval.current = setInterval(() => {
                    const connectionKeys = Object.keys(webSocketData);
                    setConnectionCount(connectionKeys.length);

                    const totalThroughput = connectionKeys.reduce((acc, key) => {
                        const data = webSocketData[key];
                        if (data) {
                            acc += data.bytes || 0;
                        }
                        return acc;
                    }, 0);
                    setThroughput(totalThroughput);

                    // 更新趋势数据，限制最大10个点
                    setTrendData((prev) => [
                        ...prev.slice(-9),
                        { time: new Date().toLocaleTimeString(), value: totalThroughput },
                    ]);

                    // 模拟延迟数据，限制最大10个点
                    const latencyValue = Math.random() * 100;
                    setLatencyData((prev) => [
                        ...prev.slice(-9),
                        { time: new Date().toLocaleTimeString(), value: latencyValue },
                    ]);
                }, 3000); // 每 3 秒更新一次
            }
        }

        return () => {
            if (updateInterval.current) {
                clearInterval(updateInterval.current);
                updateInterval.current = null;
            }
        };
    }, [webSocketData]); // 仅在 webSocketData 变化时触发

    // 图表数据
    const throughputChartData = {
        labels: trendData.map((point) => point.time),
        datasets: [
            {
                label: "Network Throughput (bytes)",
                data: trendData.map((point) => point.value),
                borderColor: "rgba(75,192,192,1)",
                backgroundColor: "rgba(75,192,192,0.2)",
                fill: true,
                tension: 0.4,
            },
        ],
    };

    const latencyChartData = {
        labels: latencyData.map((point) => point.time),
        datasets: [
            {
                label: "Network Latency (ms)",
                data: latencyData.map((point) => point.value),
                borderColor: "rgba(255,99,132,1)",
                backgroundColor: "rgba(255,99,132,0.2)",
                fill: true,
                tension: 0.4,
            },
        ],
    };

    // 图表选项
    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
            padding: {
                top: 10,
                left: 10,
                right: 10,
                bottom: 50,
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
                    text: "Time",
                },
            },
            y: {
                title: {
                    display: true,
                    text: "Value",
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
                            <h3>Active Connections</h3>
                            <p>{connectionCount}</p>
                        </div>
                        <div className="stat-card">
                            <h3>Throughput</h3>
                            <p>{throughput} bytes</p>
                        </div>
                    </div>
                    <div className="chart-wrapper">
                        <div className="chart-container">
                            <h2>Network Usage Trend</h2>
                            <Line data={throughputChartData} options={chartOptions} />
                        </div>
                        <div className="chart-container">
                            <h2>Network Latency</h2>
                            <Line data={latencyChartData} options={chartOptions} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Dashboard;
