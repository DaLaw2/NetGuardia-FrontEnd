import React, { useState, useEffect, useContext } from "react";
import { AccessControlContext } from "../providers/AccessControlProvider";
import LoadingSpinner from "./LoadingSpinner";
import { putData } from "../utils/connectionUtils"; // 引入 putData
import { useErrorBoundary } from "react-error-boundary";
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

    useEffect(() => {
        fetchList(isIPv6, listType, showBoundary);
    }, [isIPv6, listType]);

    // 自動篩選資料邏輯
    useEffect(() => {
        const filtered = data.filter((item) =>
            item.toLowerCase().includes(searchTerm.toLowerCase())
        );
        setFilteredData(filtered);
    }, [searchTerm, data]); // 當 searchTerm 或 data 變化時觸發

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
        const newItem = prompt("Enter the item to add:");
        if (newItem) {
            const payload = {
                address: newItem,
                type: listType,
                isIPv6,
            };
            const url = `/api/access-control/${listType}`; // 假設伺服器的 API 路徑

            putData(
                url,
                payload,
                (response) => {
                    alert(`Successfully added: ${newItem}`);
                    fetchList(isIPv6, listType, showBoundary); // 重新拉取清單
                },
                (error) => {
                    alert(`Failed to add item: ${error.message}`);
                }
            );
        }
    };

    const handleRemoveItem = () => {
        alert("Remove item logic goes here!");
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
