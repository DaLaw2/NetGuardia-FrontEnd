import React, { useContext, useState, useEffect } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/WebSocketPage.css";

const TrafficTypeButtons = ["source", "destination"];
const TimeRanges = ["1min", "10min", "1hour"];

const formatTimestamp = (timestamp) => {
    if (!timestamp) return "Loading...";
    const date = new Date(Number(timestamp) / 1e6);
    date.setHours(date.getHours() + 8);
    return date.toISOString().replace("T", " ").split(".")[0];
};

const Statistics = () => {
    const { webSocketData, bootTime } = useContext(WebsocketContext);
    const [isIPv6, setIsIPv6] = useState(false);
    const [trafficType, setTrafficType] = useState("source");
    const [timeRange, setTimeRange] = useState("1min");
    const [sortConfig, setSortConfig] = useState({ key: "ip", direction: "asc" });
    const [searchTerm, setSearchTerm] = useState("");
    const [filterTerm, setFilterTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);

    const handleIPv4Click = () => {
        setIsIPv6(false);
    };

    const handleIPv6Click = () => {
        setIsIPv6(true);
    };

    const handleTrafficTypeChange = (type) => {
        setTrafficType(type);
    };

    const handleTimeRangeChange = (range) => {
        setTimeRange(range);
    };

    const parseWebSocketData = () => {
        const key = `${isIPv6 ? "ipv6" : "ipv4"}_${trafficType}_${timeRange}`;
        const data = webSocketData[key];
        if (!data)
            return null;
        return Object.entries(data).map(([ip, details]) => ({
            ip,
            bytes: details.bytes,
            packets: details.packets,
            last_seen: details.last_seen,
        }));
    };

    const sortedData = () => {
        const data = parseWebSocketData();
        if (!data)
            return null;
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

    useEffect(() => {
        const key = `${isIPv6 ? "ipv6" : "ipv4"}_${trafficType}_${timeRange}`;
        const timeout = setTimeout(() => {
            if (!webSocketData[key]) {
                throw "Unknown error";
            }
        }, 15000);

        if (webSocketData[key]) {
            clearTimeout(timeout);
            setIsLoading(false);
        }

        return () => clearTimeout(timeout);
    }, [webSocketData, isIPv6, trafficType, timeRange]);

    const data = sortedData();

    return (
        <div className="websocket-page">
            {isLoading && <LoadingSpinner />}
            {!isLoading && (
                <>
                    <div className="traffic-type-container">
                        <div className="search-box">
                            <input
                                id="search"
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Enter IP address"
                            />
                            <button className="search-btn-search" onClick={handleSearch}>
                                <i className="fa fa-search"></i>
                            </button>
                        </div>
                        <div className="group-container">
                            <button
                                className={`traffic-btn-ipv4 ${!isIPv6 ? "active" : ""}`}
                                onClick={handleIPv4Click}
                            >
                                IPv4
                            </button>
                            <button
                                className={`traffic-btn-ipv6 ${isIPv6 ? "active" : ""}`}
                                onClick={handleIPv6Click}
                            >
                                IPv6
                            </button>
                        </div>
                        <div className="group-container">
                            {TrafficTypeButtons.map((type) => (
                                <button
                                    key={type}
                                    className={`traffic-btn ${trafficType === type ? "active" : ""}`}
                                    onClick={() => handleTrafficTypeChange(type)}
                                >
                                    {type === "Src" ? "Source" : "Destination"}
                                </button>
                            ))}
                        </div>
                        <div className="group-container">
                            {TimeRanges.map((range) => (
                                <button
                                    key={range}
                                    className={`time-btn ${timeRange === range ? "active" : ""}`}
                                    onClick={() => handleTimeRangeChange(range)}
                                >
                                    {range}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="data-container">
                        {data === null ? (
                            <p>No Found Data</p>
                        ) : (
                            <div className="table-container">
                                <table className="data-table">
                                    <thead>
                                    <tr>
                                        <th
                                            onClick={() => handleSort("ip")}
                                            className={
                                                sortConfig.key === "ip"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            IP address
                                        </th>
                                        <th
                                            onClick={() => handleSort("bytes")}
                                            className={
                                                sortConfig.key === "bytes"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Bytes
                                        </th>
                                        <th
                                            onClick={() => handleSort("packets")}
                                            className={
                                                sortConfig.key === "packets"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Packets
                                        </th>
                                        <th
                                            onClick={() => handleSort("last_seen")}
                                            className={
                                                sortConfig.key === "last_seen"
                                                    ? sortConfig.direction === "asc"
                                                        ? "sorted-asc"
                                                        : "sorted-desc"
                                                    : ""
                                            }
                                        >
                                            Last seen (GMT+8)
                                        </th>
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

export default Statistics;
