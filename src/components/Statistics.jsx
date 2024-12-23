import React, { useContext, useState, useEffect } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider.jsx";
import LoadingSpinner from "./LoadingSpinner";
import "../styles/Statistics.css";

const TrafficTypeButtons = ["source", "destination"];
const DirectionButtons = ["ingress", "egress"];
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
    const [direction, setDirection] = useState("ingress");
    const [timeRange, setTimeRange] = useState("1min");
    const [sortConfig, setSortConfig] = useState({ key: "ip", direction: "asc" });
    const [searchTerm, setSearchTerm] = useState("");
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

    const handleDirectionChange = (dir) => {
        setDirection(dir);
    };

    const handleTimeRangeChange = (range) => {
        setTimeRange(range);
    };

    const parseWebSocketData = () => {
        const key = `${isIPv6 ? "ipv6" : "ipv4"}_${direction}_${trafficType}_${timeRange}`;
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
        if (!data) return null;

        if (sortConfig.key) {
            data.sort((a, b) => {
                let valA = a[sortConfig.key];
                let valB = b[sortConfig.key];

                if (sortConfig.key === "ip") {
                    const ipToNumber = (ip) => {
                        return ip.split(".").reduce((acc, octet) => acc * 256 + parseInt(octet, 10), 0);
                    };

                    const ipv6ToNumber = (ip) => {
                        const cleanIPv6 = ip.replace(/\[|\]|:[0-9]+/g, "");

                        const expandIPv6 = (ip) => {
                            const parts = ip.split("::");
                            const left = (parts[0] || "").split(":");
                            const right = (parts[1] || "").split(":");
                            const missingZeros = 8 - (left.length + right.length);
                            const zeros = Array(missingZeros).fill("0");
                            return [...left, ...zeros, ...right].map((part) => part || "0");
                        };

                        const expanded = expandIPv6(cleanIPv6);
                        const hexString = expanded.reduce((acc, part) => acc + part.padStart(4, "0"), "");
                        return BigInt("0x" + hexString);
                    };

                    valA = isIPv6 ? ipv6ToNumber(valA) : ipToNumber(valA);
                    valB = isIPv6 ? ipv6ToNumber(valB) : ipToNumber(valB);
                }

                if (valA < valB) {
                    return sortConfig.direction === "asc" ? -1 : 1;
                }
                if (valA > valB) {
                    return sortConfig.direction === "asc" ? 1 : -1;
                }
                return 0;
            });
        }

        // Apply search filter directly using searchTerm
        if (searchTerm.trim()) {
            return data.filter((row) => row.ip.toLowerCase().includes(searchTerm.trim().toLowerCase()));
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

    useEffect(() => {
        const key = `${isIPv6 ? "ipv6" : "ipv4"}_${direction}_${trafficType}_${timeRange}`;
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
    }, [webSocketData, isIPv6, trafficType, direction, timeRange]);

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
                            {DirectionButtons.map((dir) => (
                                <button
                                    key={dir}
                                    className={`traffic-btn ${direction === dir ? "active" : ""}`}
                                    onClick={() => handleDirectionChange(dir)}
                                >
                                    {dir === "ingress" ? "Ingress" : "Egress"}
                                </button>
                            ))}
                        </div>
                        <div className="group-container">
                            {TrafficTypeButtons.map((type) => (
                                <button
                                    key={type}
                                    className={`traffic-btn ${trafficType === type ? "active" : ""}`}
                                    onClick={() => handleTrafficTypeChange(type)}
                                >
                                    {type === "source" ? "Source" : "Destination"}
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