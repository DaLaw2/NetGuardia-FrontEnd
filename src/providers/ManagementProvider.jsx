import React, { createContext, useState, useEffect, useRef } from "react";
import { websocketUrl, urls } from "../AppConfig";
import { createWebSocket, fetchData } from "../utils/connectionUtils";

export const ManagementContext = createContext(null);

const IPv4FlowType = ["Src1Min", "Src10Min", "Src1Hour", "Dst1Min", "Dst10Min", "Dst1Hour"];
const IPv6FlowType = ["Src1Min", "Src10Min", "Src1Hour", "Dst1Min", "Dst10Min", "Dst1Hour"];

export const ManagementProvider = ({ children }) => {
    const wsRefs = useRef({});
    const [webSocketData, setWebSocketData] = useState({});
    const [bootTime, setBootTime] = useState(null);
    const [latencyData, setLatencyData] = useState([]); // 延迟数据状态

    // Ping URL 并计算延迟
    const calculateLatency = async () => {
        const pingUrl = urls.latency; // 替换为实际的 URL
        const startTime = Date.now();
        try {
            await fetch(pingUrl, { method: "HEAD", cache: "no-store" }); // 使用 HEAD 请求减少数据传输
            const latency = Date.now() - startTime;
            setLatencyData((prevLatencyData) => [
                ...prevLatencyData.slice(-9), // 保留最近的 10 个数据点
                { time: new Date().toLocaleTimeString(), latency },
            ]);
        } catch (error) {
            console.error("Failed to ping URL:", error);
            // 在失败时仍然记录一个超时值或默认值
            setLatencyData((prevLatencyData) => [
                ...prevLatencyData.slice(-9),
                { time: new Date().toLocaleTimeString(), latency: "N/A" },
            ]);
        }
    };


    // Fetch boot_time
    const fetchBootTime = () => {
        fetchData(
            urls.bootTime,
            (data) => setBootTime(Number(data.trim())),
            (error) => console.error("Failed to fetch boot_time:", error)
        );
    };

    // 初始化 WebSocket 连接
    const initializeWebSockets = () => {
        const types = [
            ...IPv4FlowType.map((type) => ({ type, isIPv6: false })),
            ...IPv6FlowType.map((type) => ({ type, isIPv6: true })),
        ];

        types.forEach(({ type, isIPv6 }) => {
            const key = `${isIPv6 ? "IPv6" : "IPv4"}_${type}`;
            const url = isIPv6
                ? websocketUrl.ipv6FlowStats(type)
                : websocketUrl.ipv4FlowStats(type);

            wsRefs.current[key] = createWebSocket(
                url,
                (data) =>
                    setWebSocketData((prevData) => ({
                        ...prevData,
                        [key]: data,
                    })),
                (error) => console.error(`WebSocket error for ${key}:`, error)
            );
        });
    };

    // 清理 WebSocket 连接
    const closeWebSockets = () => {
        Object.values(wsRefs.current).forEach((ws) => ws.close());
        wsRefs.current = {};
    };

    // 初始化：获取 boot_time 和设置 WebSocket
    useEffect(() => {
        fetchBootTime();
        initializeWebSockets();

        return () => closeWebSockets();
    }, []);

    // 定时获取网络延迟数据
    useEffect(() => {
        const interval = setInterval(calculateLatency, 5000); // 每 5 秒计算一次延迟
        return () => clearInterval(interval); // 清理定时器
    }, []);

    return (
        <ManagementContext.Provider
            value={{
                webSocketData,
                bootTime,
                latencyData, // 提供延迟数据
            }}
        >
            {children}
        </ManagementContext.Provider>
    );
};
