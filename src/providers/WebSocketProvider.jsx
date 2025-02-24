import React, { createContext, useState, useEffect, useRef } from "react";
import { websocketUrl, urls } from "../AppConfig";
import { createWebSocket, fetchData } from "../utils/connectionUtils";

const FlowDirections = ["source", "destination"];  // Flow directions are now source/destination
const Directions = ["ingress", "egress"];  // Directions are now ingress/egress
const TimeTypes = ["1min", "10min", "1hour"];

export const WebsocketContext = createContext(null);

export const WebSocketProvider = ({ children }) => {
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

        // 组合所有方向、流向和时间类型
        FlowDirections.forEach((flow_direction) => {  // Now FlowDirections will be the flow direction
            Directions.forEach((direction) => {  // Directions will now be the direction (ingress/egress)
                TimeTypes.forEach((timeType) => {
                    flowCombinations.push({ direction, flow_direction, timeType, isIPv6: false });
                    flowCombinations.push({ direction, flow_direction, timeType, isIPv6: true });
                });
            });
        });

        flowCombinations.forEach(({ direction, flow_direction, timeType, isIPv6 }) => {
            const key = `${isIPv6 ? "ipv6" : "ipv4"}_${direction}_${flow_direction}_${timeType}`;
            const url = isIPv6
                ? websocketUrl.ipv6FlowStats(direction, flow_direction, timeType)
                : websocketUrl.ipv4FlowStats(direction, flow_direction, timeType);

            // 創建 WebSocket 並處理資料推送
            const ws = createWebSocket(
                url,
                (data) =>
                    setWebSocketData((prevData) => ({
                        ...prevData,
                        [key]: data, // 更新對應的 WebSocket 資料
                    })),
                (error) => console.error(`WebSocket error for ${key}:`, error)
            );

            // 添加自動重連邏輯
            ws.onclose = () => {
                console.warn(`WebSocket for ${key} closed, attempting to reconnect...`);
                setTimeout(() => {
                    wsRefs.current[key] = createWebSocket(
                        url,
                        (data) =>
                            setWebSocketData((prevData) => ({
                                ...prevData,
                                [key]: data,
                            })),
                        (error) => console.error(`WebSocket error for ${key}:`, error)
                    );
                }, 1000); // 5 秒後重新連線
            };

            wsRefs.current[key] = ws;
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

    return (
        <WebsocketContext.Provider
            value={{
                webSocketData,
                bootTime,
            }}
        >
            {children}
        </WebsocketContext.Provider>
    );
};
