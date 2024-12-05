import React, { useContext, useState, useEffect } from "react";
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

    useEffect(() => {
        if (webSocketData) {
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

            // 更新趋势数据，增加最多10个时间点
            const newTrendData = [
                ...trendData.slice(-9), // 保留最近 9 个点
                { time: new Date().toLocaleTimeString(), value: totalThroughput },
            ];
            setTrendData(newTrendData);

            // 模拟延迟数据，增加最多10个时间点
            const latencyValue = Math.random() * 100; // 随机延迟数据
            const newLatencyData = [
                ...latencyData.slice(-9), // 保留最近 9 个点
                { time: new Date().toLocaleTimeString(), value: latencyValue },
            ];
            setLatencyData(newLatencyData);

            setIsLoading(false);
        }
    }, [webSocketData]);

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
