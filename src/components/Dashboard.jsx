import React, {useContext, useState, useEffect, useCallback} from "react";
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

import {Line} from "react-chartjs-2";
import {WebsocketContext} from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Dashboard.css";
import {combineLatest} from 'rxjs';
import {map, catchError} from 'rxjs/operators';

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

const parseFlowData = (rawData) => {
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

const Dashboard = () => {
    const {getIPv4FlowStream, getIPv6FlowStream} = useContext(WebsocketContext);
    const [isLoading, setIsLoading] = useState(true);
    const [networkData, setNetworkData] = useState({});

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

    const updateChartData = useCallback((newData = null) => {
        const dataToUse = newData || networkData;

        const ipv4IngressSource = calculateThroughput("ipv4", "ingress", "source", dataToUse);
        const ipv4EgressSource = calculateThroughput("ipv4", "egress", "source", dataToUse);
        const ipv6IngressSource = calculateThroughput("ipv6", "ingress", "source", dataToUse);
        const ipv6EgressSource = calculateThroughput("ipv6", "egress", "source", dataToUse);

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

        const currentTime = new Date().toLocaleTimeString('en-US');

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

    useEffect(() => {
        if (!getIPv4FlowStream || !getIPv6FlowStream) {
            return;
        }

        const flowConfigs = [
            {protocol: "ipv4", direction: "ingress", flowDirection: "source"},
            {protocol: "ipv4", direction: "egress", flowDirection: "source"},
            {protocol: "ipv6", direction: "ingress", flowDirection: "source"},
            {protocol: "ipv6", direction: "egress", flowDirection: "source"}
        ];

        const streams = flowConfigs.map(config => {
            const {protocol, direction, flowDirection} = config;
            const getStream = protocol === "ipv4" ? getIPv4FlowStream : getIPv6FlowStream;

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

        const subscription = combineLatest(streams).subscribe(results => {
            const newData = {};

            results.filter(Boolean).forEach(result => {
                const {key, protocol, data} = result;

                if (!newData[key]) {
                    newData[key] = {};
                }

                newData[key][protocol] = data;
            });

            if (Object.keys(newData).length === 0) {
                return;
            }

            setNetworkData(prevData => {
                const updatedData = {...prevData};

                Object.entries(newData).forEach(([key, protocolData]) => {
                    if (!updatedData[key]) {
                        updatedData[key] = {};
                    }

                    Object.entries(protocolData).forEach(([protocol, data]) => {
                        updatedData[key][protocol] = data;
                    });
                });

                return updatedData;
            });

            setIsLoading(false);

            setTimeout(() => updateChartData(), 0);
        });

        return () => {
            subscription.unsubscribe();
        };
    }, [getIPv4FlowStream, getIPv6FlowStream, updateChartData]);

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
                <LoadingSpinner/>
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
                            <Line data={createIPv4ChartData()} options={chartOptions}/>
                        </div>
                        <div className="chart-container">
                            <h2>IPv6 Network Usage Trend</h2>
                            <Line data={createIPv6ChartData()} options={chartOptions}/>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Dashboard;