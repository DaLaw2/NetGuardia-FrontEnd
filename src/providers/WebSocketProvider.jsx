import React, {createContext, useState, useEffect, useRef} from "react";
import {websocketUrl, urls} from "../AppConfig";
import {createWebSocket, fetchData} from "../utils/connectionUtils";
import {Subject} from 'rxjs';

export const WebsocketContext = createContext(null);

export const WebSocketProvider = ({children}) => {
    const wsRefs = useRef({});
    const [bootTime, setBootTime] = useState(null);
    const retryDelays = useRef({});
    const dataSubjects = useRef({});

    const fetchBootTime = () => {
        fetchData(
            urls.bootTime,
            (data) => setBootTime(Number(data.trim())),
            (error) => {
                throw `Failed to fetch boot_time: ${error.message}`
            }
        ).then(_ => {
        });
    };

    const getWebSocketStream = (url) => {
        if (!dataSubjects.current[url]) {
            dataSubjects.current[url] = new Subject();
        }
        return dataSubjects.current[url].asObservable();
    };

    const setupWebSocket = (url, retryCount = 0) => {
        if (wsRefs.current[url]) {
            wsRefs.current[url].close();
        }

        const ws = createWebSocket(
            url,
            (data) => {
                if (dataSubjects.current[url]) {
                    dataSubjects.current[url].next(data);
                }
            },
            (error) => console.error(`WebSocket error for ${url}:`, error)
        );

        ws.onclose = () => {
            console.warn(`WebSocket for ${url} closed. Retrying...`);
            let delay = retryDelays.current[url] || 1000;
            retryDelays.current[url] = Math.min(delay * 2, 30000);
            setTimeout(() => setupWebSocket(url, retryCount + 1), delay);
        };

        wsRefs.current[url] = ws;
        return ws;
    };

    const getAiAlertStream = () => {
        return getWebSocketStream(websocketUrl.aiAlert);
    };

    const getIPv4FlowStream = (direction, flow_direction, timeType) => {
        const url = websocketUrl.ipv4FlowStats(direction, flow_direction, timeType);
        return getWebSocketStream(url);
    };

    const getIPv6FlowStream = (direction, flow_direction, timeType) => {
        const url = websocketUrl.ipv6FlowStats(direction, flow_direction, timeType);
        return getWebSocketStream(url);
    };

    const initializeWebSockets = () => {
        setupWebSocket(websocketUrl.aiAlert);

        const directions = ["ingress", "egress"];
        const flowDirections = ["source", "destination"];
        const timeTypes = ["1min", "10min", "1hour"];

        directions.forEach(direction => {
            flowDirections.forEach(flow_direction => {
                timeTypes.forEach(timeType => {

                    setupWebSocket(websocketUrl.ipv4FlowStats(direction, flow_direction, timeType));

                    setupWebSocket(websocketUrl.ipv6FlowStats(direction, flow_direction, timeType));
                });
            });
        });
    };

    const closeWebSockets = () => {
        Object.entries(wsRefs.current).forEach(([url, ws]) => {
            try {
                ws.close();
                delete wsRefs.current[url];
            } catch (error) {
                console.error(`Failed to close WebSocket ${url}:`, error);
            }
        });

        Object.values(dataSubjects.current).forEach(subject => {
            subject.complete();
        });
        dataSubjects.current = {};
    };

    useEffect(() => {
        fetchBootTime();
        initializeWebSockets();

        return () => closeWebSockets();
    }, []);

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
