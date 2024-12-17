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
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Dashboard.css";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const formatBytes = (bytes) => {
    const units = ["KB", "MB", "GB", "TB"];
    if (bytes < 1024)
        return `${bytes} B`;
    let i = 0;
    let value = bytes / 1024;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${value.toFixed(2)} ${units[i]}`;
};

const Dashboard = () => {
    const { webSocketData } = useContext(WebsocketContext);
    const updateInterval = useRef(null);
    const [isLoading, setIsLoading] = useState(true);
    const [trendDataIPv4, setTrendDataIPv4] = useState({ source: [], destination: [] });
    const [trendDataIPv6, setTrendDataIPv6] = useState({ source: [], destination: [] });
    const [throughputIPv4, setThroughputIPv4] = useState({ source: 0, destination: 0 });
    const [throughputIPv6, setThroughputIPv6] = useState({ source: 0, destination: 0 });

    const calculateThroughput = (data, ipVersion, direction) => {
        const key = `${ipVersion}_${direction}_1hour`;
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
                    const totalBytesIPv4Source = calculateThroughput(webSocketData, "ipv4", "source");
                    const totalBytesIPv4Destination = calculateThroughput(webSocketData, "ipv4", "destination");
                    const totalBytesIPv6Source = calculateThroughput(webSocketData, "ipv6", "source");
                    const totalBytesIPv6Destination = calculateThroughput(webSocketData, "ipv6", "destination");

                    setThroughputIPv4({ source: totalBytesIPv4Source, destination: totalBytesIPv4Destination });
                    setThroughputIPv6({ source: totalBytesIPv6Source, destination: totalBytesIPv6Destination });

                    const currentTime = new Date().toLocaleTimeString();

                    setTrendDataIPv4((prev) => ({
                        source: [...prev.source.slice(-9), { time: currentTime, value: totalBytesIPv4Source / (1024 * 1024) }],
                        destination: [...prev.destination.slice(-9), { time: currentTime, value: totalBytesIPv4Destination / (1024 * 1024) }],
                    }));

                    setTrendDataIPv6((prev) => ({
                        source: [...prev.source.slice(-9), { time: currentTime, value: totalBytesIPv6Source / (1024 * 1024) }],
                        destination: [...prev.destination.slice(-9), { time: currentTime, value: totalBytesIPv6Destination / (1024 * 1024) }],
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

    const ipv4ChartData = {
        labels: trendDataIPv4.source.map((point) => point.time),
        datasets: [
            {
                label: "IPv4 Source Throughput (MB)",
                data: trendDataIPv4.source.map((point) => point.value),
                borderColor: "rgba(75,192,192,1)",
                backgroundColor: "rgba(75,192,192,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv4 Destination Throughput (MB)",
                data: trendDataIPv4.destination.map((point) => point.value),
                borderColor: "rgba(54,162,235,1)",
                backgroundColor: "rgba(54,162,235,0.2)",
                fill: true,
                tension: 0.4,
            },
        ],
    };

    const ipv6ChartData = {
        labels: trendDataIPv6.source.map((point) => point.time),
        datasets: [
            {
                label: "IPv6 Source Throughput (MB)",
                data: trendDataIPv6.source.map((point) => point.value),
                borderColor: "rgba(255,99,132,1)",
                backgroundColor: "rgba(255,99,132,0.2)",
                fill: true,
                tension: 0.4,
            },
            {
                label: "IPv6 Destination Throughput (MB)",
                data: trendDataIPv6.destination.map((point) => point.value),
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
                            <p>{formatBytes(throughputIPv4.source)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv4 Destination</h3>
                            <p>{formatBytes(throughputIPv4.destination)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Source</h3>
                            <p>{formatBytes(throughputIPv6.source)}</p>
                        </div>
                        <div className="stat-card">
                            <h3>IPv6 Destination</h3>
                            <p>{formatBytes(throughputIPv6.destination)}</p>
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
