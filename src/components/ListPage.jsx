import React, { useState, useEffect } from "react";
import { fetchData } from "../utils/connectionUtils"; // 确保fetchData路径正确
import LoadingSpinner from "./LoadingSpinner";
import ErrorModal from "./ErrorModal";
import "../styles/ListPage.css";

const ListPage = () => {
    const [isIPv6, setIsIPv6] = useState(false);
    const [listType, setListType] = useState("black");
    const [data, setData] = useState([]);
    const [filteredData, setFilteredData] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isError, setIsError] = useState(false);

    const IPv4_URLS = {
        black: "http://140.130.34.68:40960/control/access_list/ipv4/src_black_list",
        white: "http://140.130.34.68:40960/control/access_list/ipv4/src_white_list",
    };
    const IPv6_URLS = {
        black: "http://140.130.34.68:40960/control/access_list/ipv6/src_black_list",
        white: "http://140.130.34.68:40960/control/access_list/ipv6/src_white_list",
    };

    const fetchList = () => {
        const url = isIPv6 ? IPv6_URLS[listType] : IPv4_URLS[listType];
        setIsLoading(true);
        setIsError(false);

        fetchData(
            url,
            (data) => {
                const parsedData = JSON.parse(data);
                const dataArray = Object.keys(parsedData); // 获取对象的键作为数组
                if (dataArray.length === 0) {
                    setData([]);
                    setFilteredData([]);
                } else {
                    setData(dataArray);
                    setFilteredData(dataArray); // 初始化过滤数据
                }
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

    const handleListTypeChange = (type) => {
        setListType(type);
    };

    const handleAddItem = () => {
        alert("Add item logic goes here!");
    };

    const handleRemoveItem = () => {
        alert("Remove item logic goes here!");
    };

    useEffect(() => {
        fetchList();
    }, [isIPv6, listType]); // 当切换 IPv4/IPv6 或切换黑白名单时重新获取数据

    return (
        <div className="list-page">
            {isError && (
                <ErrorModal
                    onRetry={() => {
                        setIsError(false);
                        fetchList();
                    }}
                />
            )}
            {!isError && isLoading && <LoadingSpinner />}
            {!isError && !isLoading && (
                <>
                    <div className="control-container">
                        <div className="search-box">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search..."
                            />
                            <button onClick={handleSearch}>
                                <i className="fa fa-search"></i>
                            </button>
                        </div>
                        <div className="button-group">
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
                            <button
                                className={`list-btn ${listType === "black" ? "active" : ""}`}
                                onClick={() => handleListTypeChange("black")}
                            >
                                Black
                            </button>
                            <button
                                className={`list-btn ${listType === "white" ? "active" : ""}`}
                                onClick={() => handleListTypeChange("white")}
                            >
                                White
                            </button>
                            <button className="action-btn" onClick={handleAddItem}>
                                Add
                            </button>
                            <button className="action-btn" onClick={handleRemoveItem}>
                                Remove
                            </button>
                        </div>
                    </div>
                    <div className="table-container">
                        {filteredData.length === 0 ? (
                            <p>No data available</p>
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
