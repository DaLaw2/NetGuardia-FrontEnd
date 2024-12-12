import React, { useState, useEffect } from "react";
import { fetchData } from "../utils/connectionUtils"; // 确保fetchData路径正确
import LoadingSpinner from "./LoadingSpinner";
import ErrorModal from "./ErrorModal";
import "../styles/List.css";

const ListPage = () => {
    const [isIPv6, setIsIPv6] = useState(false);
    const [data, setData] = useState([]);
    const [filteredData, setFilteredData] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isError, setIsError] = useState(false);

    const IPv4_URL = "http://140.130.34.68:40960/control/ipv4/src_black_list";
    const IPv6_URL = "http://140.130.34.68:40960/control/ipv6/src_black_list";

    const fetchBlacklist = () => {
        const url = isIPv6 ? IPv6_URL : IPv4_URL;
        setIsLoading(true);
        setIsError(false);

        fetchData(
            url,
            (data) => {
                const parsedData = data.split("\n").filter(Boolean); // 将数据按行解析为数组
                setData(parsedData);
                setFilteredData(parsedData); // 初始化过滤数据
                setIsLoading(false);
            },
            () => {
                setIsError(true);
                setIsLoading(false);
            }
        );
    };

    const handleSearch = () => {
        const filtered = data.filter((item) =>
            item.toLowerCase().includes(searchTerm.toLowerCase())
        );
        setFilteredData(filtered);
    };

    const handleIPv4Click = () => {
        setIsIPv6(false);
    };

    const handleIPv6Click = () => {
        setIsIPv6(true);
    };

    useEffect(() => {
        fetchBlacklist();
    }, [isIPv6]); // 当切换 IPv4/IPv6 时重新获取数据

    return (
        <div className="list-page">
            {isError && (
                <ErrorModal
                    onRetry={() => {
                        setIsError(false);
                        fetchBlacklist();
                    }}
                />
            )}
            {!isError && isLoading && <LoadingSpinner />}
            {!isError && !isLoading && (
                <>
                    <div className="control-container">
                        <button
                            className={`toggle-btn ${!isIPv6 ? "active" : ""}`}
                            onClick={handleIPv4Click}
                        >
                            IPv4
                        </button>
                        <button
                            className={`toggle-btn ${isIPv6 ? "active" : ""}`}
                            onClick={handleIPv6Click}
                        >
                            IPv6
                        </button>
                        <div className="search-box">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search..."
                            />
                            <button onClick={handleSearch}>Search</button>
                        </div>
                    </div>
                    <div className="table-container">
                        {filteredData.length === 0 ? (
                            <p>No data found</p>
                        ) : (
                            <table className="blacklist-table">
                                <thead>
                                <tr>
                                    <th>Address</th>
                                </tr>
                                </thead>
                                <tbody>
                                {filteredData.map((item, index) => (
                                    <tr key={index}>
                                        <td>{item}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}
        </div>
    );
};

export default ListPage;
