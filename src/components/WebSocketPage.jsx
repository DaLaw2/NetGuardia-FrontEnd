import React, { useContext, useState, useEffect } from "react";
import { ManagementContext } from "../providers/ManagementProvider";
import LoadingSpinner from "./LoadingSpinner";
import ErrorModal from "./ErrorModal";
import "../styles/WebSocketPage.css";

const IPv4FlowType = ["Src1Min", "Src10Min", "Src1Hour", "Dst1Min", "Dst10Min", "Dst1Hour"];
const IPv6FlowType = ["Src1Min", "Src10Min", "Src1Hour", "Dst1Min", "Dst10Min", "Dst1Hour"];

const formatTimestamp = (timestamp) => {
    if (!timestamp) return "Loading...";
    const date = new Date(Number(timestamp) / 1e6);
    date.setHours(date.getHours() + 8);
    return date.toISOString().replace("T", " ").split(".")[0];
};

const WebSocketPage = () => {
    const { webSocketData, bootTime } = useContext(ManagementContext);
    const [isIPv6, setIsIPv6] = useState(false);
    const [flowType, setFlowType] = useState(IPv4FlowType[0]);
    const [sortConfig, setSortConfig] = useState({ key: "ip", direction: "asc" });
    const [searchTerm, setSearchTerm] = useState("");
    const [filterTerm, setFilterTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isError, setIsError] = useState(false);

    const toggleIPv6 = () => {
        setIsIPv6(!isIPv6);
        setFlowType(!isIPv6 ? IPv6FlowType[0] : IPv4FlowType[0]);
    };

    const handleFlowTypeChange = (e) => {
        setFlowType(e.target.value);
    };

    const parseWebSocketData = () => {
        const key = `${isIPv6 ? "IPv6" : "IPv4"}_${flowType}`;
        const data = webSocketData[key];
        if (!data) return null;
        return Object.entries(data).map(([ip, details]) => ({
            ip,
            bytes: details.bytes,
            packets: details.packets,
            last_seen: details.last_seen,
        }));
    };

    const sortedData = () => {
        const data = parseWebSocketData();
        if (!data) return null;

        if (sortConfig.key) {
            data.sort((a, b) => {
                if (a[sortConfig.key] < b[sortConfig.key]) {
                    return sortConfig.direction === "asc" ? -1 : 1;
                }
                if (a[sortConfig.key] > b[sortConfig.key]) {
                    return sortConfig.direction === "asc" ? 1 : -1;
                }
                return 0;
            });
        }

        if (filterTerm) {
            return data.filter((row) => row.ip.includes(filterTerm));
        }

        return data;
    };

    const handleSort = (key) => {
        let direction = "asc";
        if (sortConfig.key === key && sortConfig.direction === "asc") {
            direction = "desc";
        }
        setSortConfig({ key, direction });
    };

    const handleSearch = () => {
        setFilterTerm(searchTerm.trim());
    };

    const retryConnection = () => {
        setIsError(false);
        setIsLoading(true);

        // 模拟重新连接逻辑
        setTimeout(() => {
            const key = `${isIPv6 ? "IPv6" : "IPv4"}_${flowType}`;
            if (!webSocketData[key]) {
                setIsError(true); // 如果重新连接仍然失败，则显示错误窗口
            } else {
                setIsLoading(false);
            }
        }, 2000);
    };

    useEffect(() => {
        const key = `${isIPv6 ? "IPv6" : "IPv4"}_${flowType}`;
        const timeout = setTimeout(() => {
            if (!webSocketData[key]) {
                setIsError(true); // 如果超过 15 秒连接未成功，显示错误
                setIsLoading(false);
            }
        }, 15000); // 15 秒连接超时

        if (webSocketData[key]) {
            clearTimeout(timeout); // 如果连接成功，清除超时
            setIsLoading(false);
        }

        return () => clearTimeout(timeout); // 清理定时器
    }, [webSocketData, isIPv6, flowType]);

    const data = sortedData();

    return (
        <div className="websocket-page">
            {isError && (
                <>
                    <ErrorModal onRetry={retryConnection} />
                    <LoadingSpinner />
                </>
            )}
            {!isError && isLoading && <LoadingSpinner />}
            {!isLoading && !isError && (
                <>
                    <div className="toggle-container">
                        <label>
                            <input
                                type="checkbox"
                                checked={isIPv6}
                                onChange={toggleIPv6}
                            />
                            Using IPv6
                        </label>
                    </div>
                    <div className="flowtype-container">
                        <label htmlFor="flowType">Select traffic type:</label>
                        <select
                            id="flowType"
                            value={flowType}
                            onChange={handleFlowTypeChange}
                        >
                            {(isIPv6 ? IPv6FlowType : IPv4FlowType).map((type) => (
                                <option key={type} value={type}>
                                    {type}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="search-container">
                        <label htmlFor="search">Search:</label>
                        <div className="search-box">
                            <input
                                id="search"
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Please enter IP address"
                            />
                            <button className="search-button" onClick={handleSearch}>
                                <i className="fa fa-search"></i>
                            </button>
                        </div>
                    </div>
                    <div className="data-container">
                        <h3>Data：</h3>
                        {data === null ? (
                            <p>No Found Data</p>
                        ) : (
                            <div className="table-container">
                                <table className="data-table">
                                    <thead>
                                    <tr>
                                        <th onClick={() => handleSort("ip")}>IP address</th>
                                        <th onClick={() => handleSort("bytes")}>Bytes</th>
                                        <th onClick={() => handleSort("packets")}>Packets</th>
                                        <th onClick={() => handleSort("last_seen")}>Last seen (GMT+8)</th>
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {data.map((row, index) => (
                                        <tr key={index}>
                                            <td>{row.ip}</td>
                                            <td>{row.bytes}</td>
                                            <td>{row.packets}</td>
                                            <td>
                                                {bootTime
                                                    ? formatTimestamp(bootTime + row.last_seen)
                                                    : "Loading..."}
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default WebSocketPage;
