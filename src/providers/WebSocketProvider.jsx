import React, { createContext, useState, useEffect, useRef } from "react";
import { websocketUrl, urls } from "../AppConfig";
import { createWebSocket, fetchData } from "../utils/connectionUtils";

const FlowDirections = ["source", "destination"];
const Directions = ["ingress", "egress"];
const TimeTypes = ["1min", "10min", "1hour"];

export const WebsocketContext = createContext(null);

export const WebSocketProvider = ({ children }) => {
    const wsRefs = useRef({});
    const retryDelays = useRef({});
    const [webSocketData, setWebSocketData] = useState({});
    const [bootTime, setBootTime] = useState(null);
    const subscribers = useRef([]);

    // 訂閱函式
    const subscribe = (callback) => {
        subscribers.current.push(callback);
        return () => {
            subscribers.current = subscribers.current.filter(sub => sub !== callback);
        };
    };

    // 發送通知給訂閱者
    const notifySubscribers = (key, data) => {
        subscribers.current.forEach(callback => callback({ key, data }));
    };

    // 取得 bootTime
    const fetchBootTime = () => {
        fetchData(
            urls.bootTime,
            (data) => setBootTime(Number(data.trim())),
            (error) => console.error("Failed to fetch boot_time:", error)
        );
    };

    // 初始化 WebSocket 連線
    const initializeWebSockets = () => {
        const flowCombinations = [];

        FlowDirections.forEach((flow_direction) => {
            Directions.forEach((direction) => {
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

            const setupWebSocket = (retryCount = 0) => {
                if (wsRefs.current[key]) {
                    wsRefs.current[key].close(); // 避免多重連線
                }

                const ws = createWebSocket(
                    url,
                    (data) => {
                        setWebSocketData((prevData) => ({
                            ...prevData,
                            [key]: data,
                        }));
                        notifySubscribers(key, data); // 通知訂閱者數據更新
                    },
                    (error) => console.error(`WebSocket error for ${key}:`, error)
                );

                ws.onclose = () => {
                    console.warn(`WebSocket for ${key} closed. Retrying...`);
                    let delay = retryDelays.current[key] || 1000;
                    retryDelays.current[key] = Math.min(delay * 2, 30000); // 最大 30 秒重試間隔
                    setTimeout(() => setupWebSocket(retryCount + 1), delay);
                };

                wsRefs.current[key] = ws;
            };

            setupWebSocket();
        });
    };

    // 關閉所有 WebSocket
    const closeWebSockets = () => {
        Object.entries(wsRefs.current).forEach(([key, ws]) => {
            try {
                ws.close();
                delete wsRefs.current[key];
            } catch (error) {
                console.error(`Failed to close WebSocket ${key}:`, error);
            }
        });
    };

    // 初始化 boot_time 和 WebSocket
    useEffect(() => {
        fetchBootTime();
        initializeWebSockets();

        return () => closeWebSockets();
    }, []);

    return (
        <WebsocketContext.Provider value={{ webSocketData, bootTime, subscribe }}>
            {children}
        </WebsocketContext.Provider>
    );
};
