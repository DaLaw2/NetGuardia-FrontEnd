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
    const [latencyData, setLatencyData] = useState([]); // 新增延迟数据状态

    // Fetch boot_time
    const fetchBootTime = () => {
        fetchData(
            urls.bootTime,
            (data) => setBootTime(Number(data.trim())), // 成功回调
            (error) => console.error("Failed to fetch boot_time:", error) // 失败回调
        );
    };

    // Fetch network latency
    const fetchLatency = () => {
        fetchData(
            urls.latency, // 假设在 AppConfig 中定义了 `latency` 的 URL
            (data) =>
                setLatencyData((prevLatencyData) => [
                    ...prevLatencyData.slice(-19), // 只保留最近的 20 个数据点
                    { time: new Date().toLocaleTimeString(), latency: data.latency },
                ]), // 成功回调
            (error) => console.error("Failed to fetch latency:", error) // 失败回调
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
                    })), // onMessage 回调
                (error) => console.error(`WebSocket error for ${key}:`, error) // onError 回调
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
        const interval = setInterval(fetchLatency, 5000); // 每 5 秒获取一次
        return () => clearInterval(interval); // 清理定时器
    }, []);

    return (
        <ManagementContext.Provider
            value={{
                webSocketData,
                bootTime,
                latencyData, // 将延迟数据提供给上下文
            }}
        >
            {children}
        </ManagementContext.Provider>
    );
};
