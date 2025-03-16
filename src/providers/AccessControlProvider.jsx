import React, { createContext, useState, useCallback, useMemo } from "react";
import { fetchData } from "../utils/connectionUtils";
import { urls } from "../AppConfig.js";

export const AccessControlContext = createContext({
    data: [],
    filteredData: [],
    isLoading: false,
    setFilteredData: () => {},
    fetchList: () => {},
});

export const AccessControlProvider = ({ children }) => {
    const [data, setData] = useState([]);
    const [filteredData, setFilteredData] = useState([]);
    const [isLoading, setIsLoading] = useState(false);

    // 使用 useCallback 優化函數，避免不必要的重新渲染
    const fetchList = useCallback((isIPv6, listType, onError) => {
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        // 只在開發環境記錄日誌，減少生產環境的不必要輸出
        if (process.env.NODE_ENV === 'development') {
            console.log(`Fetching from URL: ${url}`);
        }

        setIsLoading(true);

        fetchData(
            url,
            (response) => {
                try {
                    const parsedData = JSON.parse(response);
                    // 優化資料轉換邏輯，更有效率地處理資料
                    const dataArray = Object.entries(parsedData).map(([ip, ports]) => ({
                        ip,
                        ports,
                    }));

                    setData(dataArray);
                    setFilteredData(dataArray);
                } catch (error) {
                    console.error("Error parsing data:", error);
                    if (onError) onError(new Error("Invalid data format"));
                } finally {
                    setIsLoading(false);
                }
            },
            (error) => {
                console.error(`Error fetching from ${url}:`, error);
                setIsLoading(false);
                if (onError) onError(new Error("Network error: Please check your connection"));
            }
        );
    }, []);

    // 使用 useMemo 計算 context 值，避免不必要的重新渲染
    const contextValue = useMemo(() => ({
        data,
        filteredData,
        isLoading,
        setFilteredData,
        fetchList,
    }), [data, filteredData, isLoading, fetchList]);

    return (
        <AccessControlContext.Provider value={contextValue}>
            {children}
        </AccessControlContext.Provider>
    );
};