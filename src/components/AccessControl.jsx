import React, { useState, useEffect } from "react";
import { fetchData } from "../utils/connectionUtils"; // 确保fetchData路径正确
import LoadingSpinner from "./LoadingSpinner";
import {useErrorBoundary} from "react-error-boundary";
import ErrorDialog from "./ErrorDialog.jsx";
import {urls} from "../AppConfig.js";
import "../styles/ListPage.css";

const AccessControl = () => {
    const {showBoundary} = useErrorBoundary();
    const [isIPv6, setIsIPv6] = useState(false);
    const [data, setData] = useState([]);
    const [listType, setListType] = useState("black_list");
    const [filteredData, setFilteredData] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);

    const fetchList = () => {
        const url = isIPv6 ? urls.access_control.ipv4[listType] : urls.access_control.ipv4[listType];
        setIsLoading(true);

        fetchData(
            url,
            (data) => {
                const parsedData = JSON.parse(data);
                const dataArray = Object.keys(parsedData);
                if (dataArray.length === 0) {
                    setData([]);
                    setFilteredData([]);
                } else {
                    setData(dataArray);
                    setFilteredData(dataArray);
                }
                setIsLoading(false);
            },
            () => {
                showBoundary(new Error("You are offline"));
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
            {isLoading && <LoadingSpinner />}
            {!isLoading && (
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
                                onClick={() => handleListTypeChange("black_list")}
                            >
                                Black
                            </button>
                            <button
                                className={`list-btn ${listType === "white" ? "active" : ""}`}
                                onClick={() => handleListTypeChange("white_list")}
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

export default AccessControl;
