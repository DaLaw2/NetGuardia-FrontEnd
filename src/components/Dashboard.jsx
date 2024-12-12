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

    // Throughput States
    const [throughputIPv4, setThroughputIPv4] = useState({ src: 0, dst: 0 });
    const [throughputIPv6, setThroughputIPv6] = useState({ src: 0, dst: 0 });
    const [trendDataIPv4, setTrendDataIPv4] = useState({ src: [], dst: [] });
    const [trendDataIPv6, setTrendDataIPv6] = useState({ src: [], dst: [] });

    const updateInterval = useRef(null);

    const calculateThroughput = (data, ipVersion, type) => {
        const key = `${ipVersion}_${type}1Hour`;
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
        if (webSocketData) {
            setIsLoading(false);

            if (!updateInterval.current) {
                updateInterval.current = setInterval(() => {
                    // Calculate Throughput
                    const totalBytesIPv4Src = calculateThroughput(webSocketData, "IPv4", "Src");
                    const totalBytesIPv4Dst = calculateThroughput(webSocketData, "IPv4", "Dst");
                    const totalBytesIPv6Src = calculateThroughput(webSocketData, "IPv6", "Src");
                    const totalBytesIPv6Dst = calculateThroughput(webSocketData, "IPv6", "Dst");

                    setThroughputIPv4({ src: totalBytesIPv4Src, dst: totalBytesIPv4Dst });
                    setThroughputIPv6({ src: totalBytesIPv6Src, dst: totalBytesIPv6Dst });

                    const currentTime = new Date().toLocaleTimeString();

                    // Update IPv4 Trend Data
                    setTrendDataIPv4((prev) => ({
                        src: [...prev.src.slice(-9), { time: currentTime, value: totalBytesIPv4Src / (1024 * 1024) }],
                        dst: [...prev.dst.slice(-9), { time: currentTime, value: totalBytesIPv4Dst / (1024 * 1024) }],
                    }));

                    // Update IPv6 Trend Data
                    setTrendDataIPv6((prev) => ({
                        src: [...prev.src.slice(-9), { time: currentTime, value: totalBytesIPv6Src / (1024 * 1024) }],
                        dst: [...prev.dst.slice(-9), { time: currentTime, value: totalBytesIPv6Dst / (1024 * 1024) }],
                    }));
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

    // Chart Data for IPv4
    const ipv4ChartData = {
        labels: trendDataIPv4.src.map((point) => point.time),
        datasets: [
            {
                label: "IPv4 Source Throughput (MB)",
                data: trendDataIPv4.src.map((point) => point.value),
                borderColor: "rgba(75,192,192,1)",
                backgroundColor: "rgba(75,192,192,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv4 Destination Throughput (MB)",
                data: trendDataIPv4.dst.map((point) => point.value),
                borderColor: "rgba(54,162,235,1)",
                backgroundColor: "rgba(54,162,235,0.2)",
                fill: true,
                tension: 0.4,
            },
        ],
    };

    // Chart Data for IPv6
    const ipv6ChartData = {
        labels: trendDataIPv6.src.map((point) => point.time),
        datasets: [
            {
                label: "IPv6 Source Throughput (MB)",
                data: trendDataIPv6.src.map((point) => point.value),
                borderColor: "rgba(255,99,132,1)",
                backgroundColor: "rgba(255,99,132,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv6 Destination Throughput (MB)",
                data: trendDataIPv6.dst.map((point) => point.value),
                borderColor: "rgba(255,206,86,1)",
                backgroundColor: "rgba(255,206,86,0.2)",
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
                            <h3>IPv4 Source</h3>
                            <p>{formatBytes(throughputIPv4.src)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv4 Destination</h3>
                            <p>{formatBytes(throughputIPv4.dst)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Source</h3>
                            <p>{formatBytes(throughputIPv6.src)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Destination</h3>
                            <p>{formatBytes(throughputIPv6.dst)}</p>
                        </div>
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
