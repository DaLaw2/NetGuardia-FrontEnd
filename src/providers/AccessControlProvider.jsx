import React, { createContext, useState } from "react";
import { fetchData } from "../utils/connectionUtils";
import { urls } from "../AppConfig.js";

// Create the context with a default value that matches the shape of the context
// eslint-disable-next-line react-refresh/only-export-components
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

    const fetchList = (isIPv6, listType, onError) => {
        console.log(`fetchList called with isIPv6=${isIPv6}, listType=${listType}`); // 调试信息
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        console.log(`Fetching from URL: ${url}`); // 输出 URL

        setIsLoading(true);

        fetchData(
            url,
            (response) => {
                console.log(`Response from ${url}:`, response); // 调试成功响应
                const parsedData = JSON.parse(response);
                const dataArray = Object.keys(parsedData).map((ip) => ({
                    ip,
                    ports: parsedData[ip],
                }));

                setData(dataArray);
                setFilteredData(dataArray);
                setIsLoading(false);
            },
            (error) => {
                console.error(`Error fetching from ${url}:`, error); // 调试错误
                setIsLoading(false);
                if (onError) onError(new Error("You are offline"));
            }
        );
    };


    const value = {
        data,
        filteredData,
        isLoading,
        setFilteredData,
        fetchList,
    };

    return (
        <AccessControlContext.Provider value={value}>
            {children}
        </AccessControlContext.Provider>
    );
};
