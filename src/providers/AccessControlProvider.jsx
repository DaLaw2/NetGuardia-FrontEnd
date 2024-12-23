import React, { createContext, useState } from "react";
import { fetchData } from "../utils/connectionUtils";
import { urls } from "../AppConfig.js";

// Create the context with a default value that matches the shape of the context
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
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];
        setIsLoading(true);

        fetchData(
            url,
            (response) => {
                const parsedData = JSON.parse(response);

                // 解析为 [{ address, ports }]
                const dataArray = Object.entries(parsedData).map(([address, ports]) => ({
                    address,
                    ports,
                }));

                setData(dataArray);
                setFilteredData(dataArray);
                setIsLoading(false);
            },
            () => {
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