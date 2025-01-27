import React, { useState, useEffect, useContext } from "react";
import { AccessControlContext } from "../providers/AccessControlProvider";
import LoadingSpinner from "./LoadingSpinner";
import { putData } from "../utils/connectionUtils";
import { useErrorBoundary } from "react-error-boundary";
import { urls } from "../AppConfig";
import "../styles/ListPage.css";

const AccessControl = () => {
    const { showBoundary } = useErrorBoundary();
    const {
        data,
        filteredData,
        isLoading,
        setFilteredData,
        fetchList,
    } = useContext(AccessControlContext);

    const [isIPv6, setIsIPv6] = useState(false);
    const [listType, setListType] = useState("black_list");
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false); // 控制模態框的開關
    const [newItem, setNewItem] = useState(""); // 儲存輸入的新增項目

    useEffect(() => {
        console.log("Setting up interval for fetching data every 10 seconds...");
        // 页面加载时立即调用 fetchList
        console.log("Initial fetchList call...");
        fetchList(isIPv6, listType, showBoundary);

        const interval = setInterval(() => {
            console.log("Interval triggered. Calling fetchList...");
            fetchList(isIPv6, listType, showBoundary);
        }, 10000);

        return () => {
            console.log("Clearing interval...");
            clearInterval(interval);
        };
    }, [isIPv6, listType]);

    // 自動篩選資料邏輯
    useEffect(() => {
        const filtered = data.filter(({ ip }) =>
            ip.toLowerCase().includes(searchTerm.toLowerCase())
        );
        setFilteredData(filtered);
    }, [searchTerm, data]);

    const handleIPv4Click = () => {
        setIsIPv6(false);
    };

    const handleIPv6Click = () => {
        setIsIPv6(true);
    };

    const handleListTypeChange = (type) => {
        setListType(type);
    };

    const handleAddItemClick = () => {
        setIsModalOpen(true); // 打開模態框
    };

    const handleAddItemSubmit = () => {
        if (newItem.trim()) {
            const url = isIPv6
                ? urls.access_control.ipv6[listType]
                : urls.access_control.ipv4[listType];

            putData(
                url,
                newItem , // API 数据格式
                () => {
                    alert(`Successfully added: ${newItem}`);
                    setIsModalOpen(false);
                    setNewItem("");
                    fetchList(isIPv6, listType, showBoundary); // 刷新列表
                },
                (error) => {
                    alert(`Failed to add item: ${error.message}`);
                }
            );
        } else {
            alert("Please enter a valid address.");
        }
    };

    const handleModalClose = () => {
        setIsModalOpen(false); // 關閉模態框
        setNewItem(""); // 清空輸入框
    };

    return (
        <div className="list-page">
            {isLoading && <LoadingSpinner />}
            {!isLoading && (
                <>
                    <div className="control-container">
                        <div className="search">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)} // 實現即時搜尋
                                placeholder="Search..."
                            />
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
                                className={`list-btn ${listType === "black_list" ? "active" : ""}`}
                                onClick={() => handleListTypeChange("black_list")}
                            >
                                Black
                            </button>
                            <button
                                className={`list-btn ${listType === "white_list" ? "active" : ""}`}
                                onClick={() => handleListTypeChange("white_list")}
                            >
                                White
                            </button>
                            <button className="action-btn" onClick={handleAddItemClick}>
                                Add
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
                                    <th>IP Address</th>
                                    <th>Ports</th>
                                </tr>
                                </thead>
                                <tbody>
                                {filteredData.map(({ ip, ports }, index) => (
                                    <tr key={index}>
                                        <td>{ip}</td>
                                        <td>{ports.join(", ")}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}

            {/* 模態框 */}
            {isModalOpen && (
                <div className="modal">
                    <div className="modal-content">
                        <h2>Add new IP item</h2>
                        <input
                            type="text"
                            value={newItem}
                            onChange={(e) => setNewItem(e.target.value)}
                            placeholder="Enter new item"
                        />
                        <div className="modal-buttons">
                            <button className="modal-close" onClick={handleModalClose}>
                                Cancel
                            </button>
                            <button className="modal-submit" onClick={handleAddItemSubmit}>
                                Submit
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AccessControl;
