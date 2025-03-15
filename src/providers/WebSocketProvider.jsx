import React, { createContext, useState, useEffect, useRef } from "react";
import { websocketUrl, urls } from "../AppConfig";
import { createWebSocket, fetchData } from "../utils/connectionUtils";
import { Subject } from 'rxjs';

export const WebsocketContext = createContext(null);

export const WebSocketProvider = ({ children }) => {
    const wsRefs = useRef({}); // 存儲 WebSocket 實例
    const [bootTime, setBootTime] = useState(null);
    const retryDelays = useRef({}); // 存儲重試延遲時間
    const dataSubjects = useRef({}); // RxJS Subjects 存儲

    // 取得 bootTime
    const fetchBootTime = () => {
        fetchData(
            urls.bootTime,
            (data) => setBootTime(Number(data.trim())),
            (error) => {
                throw `Failed to fetch boot_time: ${error.message}`
            }
            // eslint-disable-next-line no-unused-vars
        ).then(_ => {});
    };

    // 獲取指定 WebSocket 的數據流
    const getWebSocketStream = (url) => {
        // 如果不存在該 URL 的 Subject，則創建一個
        if (!dataSubjects.current[url]) {
            dataSubjects.current[url] = new Subject();
        }
        return dataSubjects.current[url].asObservable();
    };

    // 設置單個 WebSocket 連接
    const setupWebSocket = (url, retryCount = 0) => {
        // 如果已存在，先關閉
        if (wsRefs.current[url]) {
            wsRefs.current[url].close();
        }

        const ws = createWebSocket(
            url,
            (data) => {
                // 直接發送原始數據到對應的 Subject
                if (dataSubjects.current[url]) {
                    dataSubjects.current[url].next(data);
                }
            },
            (error) => console.error(`WebSocket error for ${url}:`, error)
        );

        // 斷線重連邏輯
        ws.onclose = () => {
            console.warn(`WebSocket for ${url} closed. Retrying...`);
            let delay = retryDelays.current[url] || 1000;
            retryDelays.current[url] = Math.min(delay * 2, 30000); // 最大 30 秒重試間隔
            setTimeout(() => setupWebSocket(url, retryCount + 1), delay);
        };

        wsRefs.current[url] = ws;
        return ws;
    };

    // 獲取 AI 警報 WebSocket 流
    const getAiAlertStream = () => {
        return getWebSocketStream(websocketUrl.aiAlert);
    };

    // 獲取 IPv4 流量統計 WebSocket 流
    const getIPv4FlowStream = (direction, flow_direction, timeType) => {
        const url = websocketUrl.ipv4FlowStats(direction, flow_direction, timeType);
        return getWebSocketStream(url);
    };

    // 獲取 IPv6 流量統計 WebSocket 流
    const getIPv6FlowStream = (direction, flow_direction, timeType) => {
        const url = websocketUrl.ipv6FlowStats(direction, flow_direction, timeType);
        return getWebSocketStream(url);
    };

    // 初始化所有 WebSocket 連接
    const initializeWebSockets = () => {
        // 設置 AI 警報 WebSocket
        setupWebSocket(websocketUrl.aiAlert);

        // 設置流量統計 WebSocket
        const directions = ["ingress", "egress"];
        const flowDirections = ["source", "destination"];
        const timeTypes = ["1min", "10min", "1hour"];

        directions.forEach(direction => {
            flowDirections.forEach(flow_direction => {
                timeTypes.forEach(timeType => {
                    // 設置 IPv4 連接
                    setupWebSocket(websocketUrl.ipv4FlowStats(direction, flow_direction, timeType));
                    // 設置 IPv6 連接
                    setupWebSocket(websocketUrl.ipv6FlowStats(direction, flow_direction, timeType));
                });
            });
        });
    };

    // 關閉所有 WebSocket 連接
    const closeWebSockets = () => {
        Object.entries(wsRefs.current).forEach(([url, ws]) => {
            try {
                ws.close();
                delete wsRefs.current[url];
            } catch (error) {
                console.error(`Failed to close WebSocket ${url}:`, error);
            }
        });

        // 完成並清理所有 Subjects
        Object.values(dataSubjects.current).forEach(subject => {
            subject.complete();
        });
        dataSubjects.current = {};
    };

    // 初始化
    useEffect(() => {
        fetchBootTime();
        initializeWebSockets();

        // 組件卸載時清理
        return () => closeWebSockets();
    }, []);

    // 提供給消費組件的上下文值
    const contextValue = {
        bootTime,
        getAiAlertStream,
        getIPv4FlowStream,
        getIPv6FlowStream
    };

    return (
        <WebsocketContext.Provider value={contextValue}>
            {children}
        </WebsocketContext.Provider>
    );
};
