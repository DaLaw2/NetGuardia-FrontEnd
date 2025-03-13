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
    const [aiLogs, setAiLogs] = useState([]);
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
        // AI 偵測 WebSocket
        const setupAiWebSocket = (retryCount = 0) => {
            const key = "ai";
            const url = websocketUrl.aiAlert;

            if (wsRefs.current[key]) {
                wsRefs.current[key].close();
            }

            const ws = createWebSocket(
                url,
                (data) => {
                    try {
                        // 確保 data 是字串，如果不是則轉換成字串
                        const dataStr = typeof data === 'string' ? data : JSON.stringify(data);

                        // 處理兩種可能的格式：JSON 字串或包含跳脫字元的字串
                        let parsedData;
                        if (dataStr.includes('\\')) {
                            // 處理包含跳脫字元的字串
                            // 先移除所有反斜線，然後嘗試解析
                            const cleanedData = dataStr.replace(/\\/g, "");
                            try {
                                parsedData = JSON.parse(cleanedData);
                                // eslint-disable-next-line no-unused-vars
                            } catch (innerError) {
                                // 如果解析失敗，嘗試按特定格式解析
                                parsedData = parseManuallyFromString(dataStr);
                            }
                        } else {
                            // 嘗試直接解析 JSON
                            try {
                                parsedData = JSON.parse(dataStr);
                                // eslint-disable-next-line no-unused-vars
                            } catch (innerError) {
                                // 如果解析失敗，嘗試按特定格式解析
                                parsedData = parseManuallyFromString(dataStr);
                            }
                        }

                        const logEntry = {
                            timestamp: parsedData.timestamp || "N/A",
                            message: parsedData.message || "No message",
                            source_ip: parsedData.source_ip || "Unknown",
                            source_port: parsedData.source_port || "Unknown",
                            destination_ip: parsedData.destination_ip || "Unknown",
                            destination_port: parsedData.destination_port || "Unknown",
                            classification: parsedData.classification || "Unknown",
                            priority: parsedData.priority || "Unknown",
                            protocol: parsedData.protocol || "Unknown",
                            signature_id: parsedData.signature_id || "Unknown"
                        };

                        setAiLogs((prevLogs) => [logEntry, ...prevLogs.slice(0, 49)]); // 限制最多 50 筆日誌
                        notifySubscribers("ai", logEntry);
                    } catch (error) {
                        console.error("AI WebSocket 資料解析錯誤：", error, "原始資料：", data);
                    }
                },
                (error) => console.error(`WebSocket error for ${key}:`, error)
            );

            ws.onclose = () => {
                console.warn(`WebSocket for ${key} closed. Retrying...`);
                let delay = retryDelays.current[key] || 1000;
                retryDelays.current[key] = Math.min(delay * 2, 30000); // 最大 30 秒重試間隔
                setTimeout(() => setupAiWebSocket(retryCount + 1), delay);
            };

            wsRefs.current[key] = ws;
        };

        // 手動解析特定格式的字串
        const parseManuallyFromString = (str) => {
            const result = {};
            // 移除前後大括號
            const cleanStr = str.replace(/^\{|\}$/g, '');

            // 分割各個欄位
            const fields = cleanStr.split(',');

            fields.forEach(field => {
                // 處理每個欄位
                const matches = field.match(/(\\?)(\w+)(\\?):(\\?)([^,]+)/);
                if (matches && matches.length >= 6) {
                    const key = matches[2];
                    const value = matches[5].trim().replace(/^\\|\\$/g, '').replace(/^"|"$/g, '');
                    result[key] = value;
                }
            });

            return result;
        };

        // 流量統計 WebSocket
        const setupFlowWebSockets = () => {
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

        // 初始化所有 WebSocket
        setupAiWebSocket();
        setupFlowWebSockets();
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
        <WebsocketContext.Provider value={{ webSocketData, aiLogs, bootTime, subscribe }}>
            {children}
        </WebsocketContext.Provider>
    );
};