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

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let i = 0;
    let value = bytes / 1024;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${value.toFixed(2)} ${units[i]}`;
};

const Dashboard = () => {
    const { webSocketData } = useContext(ManagementContext);
    const [isLoading, setIsLoading] = useState(true);
    const [connectionCount, setConnectionCount] = useState(0);
    const [throughput, setThroughput] = useState(0);
    const [trendData, setTrendData] = useState([]);
    const [latencyData, setLatencyData] = useState([]);
    const updateInterval = useRef(null);

    const calculateThroughput = (data) => {
        let totalBytes = 0;
        let totalConnections = 0;

        for (const key in data) {
            const connections = data[key];
            totalConnections += Object.keys(connections).length;

            for (const connection in connections) {
                const connectionData = connections[connection];
                if (connectionData && typeof connectionData.bytes === "number") {
                    totalBytes += connectionData.bytes;
                }
            }
        }

        return { totalBytes, totalConnections };
    };

    useEffect(() => {
        if (webSocketData) {
            console.log("WebSocket Data:", webSocketData);
            setIsLoading(false);

            if (!updateInterval.current) {
                updateInterval.current = setInterval(() => {
                    const { totalBytes, totalConnections } = calculateThroughput(webSocketData);
                    setConnectionCount(totalConnections);
                    setThroughput(totalBytes);

                    setTrendData((prev) => [
                        ...prev.slice(-9),
                        { time: new Date().toLocaleTimeString(), value: totalBytes },
                    ]);

                    const latencyValue = Math.random() * 100;
                    setLatencyData((prev) => [
                        ...prev.slice(-9),
                        { time: new Date().toLocaleTimeString(), value: latencyValue },
                    ]);
                }, 1000);
            }
        }

        return () => {
            if (updateInterval.current) {
                clearInterval(updateInterval.current);
                updateInterval.current = null;
            }
        };
    }, [webSocketData]);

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
                            <p>{formatBytes(throughput)}</p>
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
