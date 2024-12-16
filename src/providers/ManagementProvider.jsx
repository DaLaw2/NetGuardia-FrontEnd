import React, { createContext, useState, useEffect, useRef } from "react";
import { websocketUrl, urls } from "../AppConfig";
import { createWebSocket, fetchData } from "../utils/connectionUtils";

export const ManagementContext = createContext(null);

const FlowDirections = ["Source", "Destination"]; // 方向: 源或目标
const TimeTypes = ["1min", "10min", "1hour"]; // 时间类型

export const ManagementProvider = ({ children }) => {
    const wsRefs = useRef({});
    const [webSocketData, setWebSocketData] = useState({});
    const [bootTime, setBootTime] = useState(null);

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
        const flowCombinations = [];

        // 组合所有方向和时间类型
        FlowDirections.forEach((direction) => {
            TimeTypes.forEach((timeType) => {
                flowCombinations.push({ direction, timeType, isIPv6: false });
                flowCombinations.push({ direction, timeType, isIPv6: true });
            });
        });

        flowCombinations.forEach(({ direction, timeType, isIPv6 }) => {
            const key = `${isIPv6 ? "IPv6" : "IPv4"}_${direction}_${timeType}`;
            const url = isIPv6
                ? websocketUrl.ipv6FlowStats(direction, timeType)
                : websocketUrl.ipv4FlowStats(direction, timeType);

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
            }}
        >
            {children}
        </ManagementContext.Provider>
    );
};
