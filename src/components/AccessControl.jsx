import React, { useState, useEffect, useContext, useCallback, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus, faTrash, faSearch, faFilter, faCheck } from "@fortawesome/free-solid-svg-icons";
import { AccessControlContext } from "../providers/AccessControlProvider";
import { putData, deleteData } from "../utils/connectionUtils";
import { useErrorBoundary } from "react-error-boundary";
import { urls } from "../AppConfig";
import "../styles/ListPage.css";

// 模態框組件，提高復用性
const Modal = ({ title, children, onClose, onSubmit, submitLabel = "Submit" }) => (
    <div className="modal">
        <div className="modal-content">
            <h2>{title}</h2>
            {children}
            <div className="modal-buttons">
                <button className="modal-close" onClick={onClose}>
                    Cancel
                </button>
                {onSubmit && (
                    <button className="modal-submit" onClick={onSubmit}>
                        {submitLabel}
                    </button>
                )}
            </div>
        </div>
    </div>
);

// 添加通知組件
const Notification = ({ message, type = "success", onClose }) => {
    useEffect(() => {
        const timer = setTimeout(() => {
            if (onClose) onClose();
        }, 3000);

        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div className={`notification ${type}`}>
            <span>{message}</span>
            <button onClick={onClose} className="notification-close">×</button>
        </div>
    );
};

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
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newIp, setNewIp] = useState("");
    const [newPort, setNewPort] = useState("");
    const [blockAllPorts, setBlockAllPorts] = useState(false);
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState(null);
    const [notification, setNotification] = useState(null);

    // 使用 useCallback 避免不必要的函數重新創建
    const handleIPv4Click = useCallback(() => setIsIPv6(false), []);
    const handleIPv6Click = useCallback(() => setIsIPv6(true), []);
    const handleListTypeChange = useCallback((type) => setListType(type), []);
    const handleAddItemClick = useCallback(() => setIsModalOpen(true), []);
    const handleModalClose = useCallback(() => {
        setIsModalOpen(false);
        setNewIp("");
        setNewPort("");
        setBlockAllPorts(false);
    }, []);

    // 添加通知
    const showNotification = useCallback((message, type = "success") => {
        setNotification({ message, type });
    }, []);

    const closeNotification = useCallback(() => {
        setNotification(null);
    }, []);

    // 优化数据获取，减少不必要的重复获取
    const fetchListData = useCallback(() => {
        fetchList(isIPv6, listType, showBoundary);
    }, [isIPv6, listType, fetchList, showBoundary]);

    useEffect(() => {
        fetchListData();
        const interval = setInterval(fetchListData, 10000);
        return () => clearInterval(interval);
    }, [fetchListData]);

    // 優化搜索邏輯，只在需要時更新過濾數據
    useEffect(() => {
        if (!searchTerm.trim()) {
            setFilteredData(data);
            return;
        }

        const lowerSearchTerm = searchTerm.toLowerCase();
        const filtered = data.filter(({ ip }) =>
            ip.toLowerCase().includes(lowerSearchTerm)
        );
        setFilteredData(filtered);
    }, [searchTerm, data, setFilteredData]);

    // 使用 useMemo 緩存計算結果，避免不必要的重新計算
    const flatData = useMemo(() =>
            filteredData.flatMap(({ ip, ports }) =>
                ports.map((port) => ({ ip, port }))
            ),
        [filteredData]);

    // 添加項目的邏輯
    const handleAddItemSubmit = useCallback(() => {
        if (!newIp.trim()) {
            showNotification("Please enter a valid IP address.", "error");
            return;
        }

        if (!blockAllPorts && !newPort.trim()) {
            showNotification("Please enter a valid Port.", "error");
            return;
        }

        const portToSend = blockAllPorts ? "0" : newPort;
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        putData(
            url,
            `${newIp}:${portToSend}`,
            () => {
                showNotification(`Successfully added: ${newIp}:${blockAllPorts ? "*" : portToSend}`, "success");
                setIsModalOpen(false);
                setNewIp("");
                setNewPort("");
                setBlockAllPorts(false);
                fetchListData();
            },
            (error) => showNotification(`Failed to add item: ${error.message}`, "error")
        );
    }, [newIp, newPort, blockAllPorts, isIPv6, listType, fetchListData, showNotification]);

    // 刪除處理邏輯
    const handleDeleteClick = useCallback((ip, port) => {
        setItemToDelete({ ip, port });
        setIsConfirmModalOpen(true);
    }, []);

    const handleDeleteCancel = useCallback(() => {
        setIsConfirmModalOpen(false);
        setItemToDelete(null);
    }, []);

    const handleDeleteConfirm = useCallback(() => {
        if (!itemToDelete) return;

        const { ip, port } = itemToDelete;
        const formattedIp = isIPv6 ? `[${ip}]` : ip;
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        deleteData(
            url,
            `${formattedIp}:${port}`,
            () => {
                showNotification(`Successfully deleted: ${formattedIp}:${port === "0" || port === 0 ? "*" : port}`, "success");
                fetchListData();
                setIsConfirmModalOpen(false);
                setItemToDelete(null);
            },
            (error) => {
                showNotification(`Failed to delete item: ${error.message}`, "error");
                setIsConfirmModalOpen(false);
                setItemToDelete(null);
            }
        );
    }, [itemToDelete, isIPv6, listType, fetchListData, showNotification]);

    // 搜尋處理
    const handleSearchChange = useCallback((e) => {
        setSearchTerm(e.target.value);
    }, []);

    // 處理全部端口勾選
    const handleBlockAllPortsChange = useCallback((e) => {
        setBlockAllPorts(e.target.checked);
        if (e.target.checked) {
            setNewPort("");
        }
    }, []);

    return (
        <div className="list-page">
            {notification && (
                <Notification
                    message={notification.message}
                    type={notification.type}
                    onClose={closeNotification}
                />
            )}

            <h1 className="page-title">Access Control Lists</h1>

            {isLoading ? (
                <div className="loading-state">
                    <p>Loading data...</p>
                </div>
            ) : (
                <>
                    <div className="control-container">
                        <div className="search">
                            <div className="search-input-wrapper">
                                <FontAwesomeIcon icon={faSearch} className="search-icon" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={handleSearchChange}
                                    placeholder="Search IP addresses..."
                                />
                            </div>
                        </div>
                        <div className="button-group">
                            <div className="toggle-btn-group">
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
                            </div>

                            <div className="list-btn-group">
                                <button
                                    className={`list-btn ${
                                        listType === "black_list" ? "active" : ""
                                    }`}
                                    onClick={() => handleListTypeChange("black_list")}
                                >
                                    <FontAwesomeIcon icon={faFilter} className="btn-icon" />
                                    Black List
                                </button>
                                <button
                                    className={`list-btn ${
                                        listType === "white_list" ? "active" : ""
                                    }`}
                                    onClick={() => handleListTypeChange("white_list")}
                                >
                                    <FontAwesomeIcon icon={faCheck} className="btn-icon" />
                                    White List
                                </button>
                            </div>

                            <button className="action-btn add-action-btn" onClick={handleAddItemClick} title="Add new entry">
                                <FontAwesomeIcon icon={faPlus} />
                                <span className="action-btn-text">Add</span>
                            </button>
                        </div>
                    </div>

                    <div className="table-container">
                        <div className="table-header">
                            <h2>{isIPv6 ? "IPv6" : "IPv4"} {listType === "black_list" ? "Blacklist" : "Whitelist"}</h2>
                            <span className="item-count">{flatData.length} entries</span>
                        </div>

                        {flatData.length === 0 ? (
                            <div className="empty-state">
                                <p>No data available</p>
                                <button className="add-btn" onClick={handleAddItemClick}>
                                    <FontAwesomeIcon icon={faPlus} />
                                    Add your first entry
                                </button>
                            </div>
                        ) : (
                            <table className="data-table">
                                <thead>
                                <tr>
                                    <th>IP Address</th>
                                    <th>Port</th>
                                    <th>Action</th>
                                </tr>
                                </thead>
                                <tbody>
                                {flatData.map(({ ip, port }, index) => (
                                    <tr key={`${ip}-${port}-${index}`}>
                                        <td className="ip-cell">{ip}</td>
                                        <td className="port-cell">{port === "0" || port === 0 ? "*" : port}</td>
                                        <td className="action-cell">
                                            <button
                                                className="delete-btn"
                                                onClick={() => handleDeleteClick(ip, port)}
                                                title="Delete entry"
                                            >
                                                <FontAwesomeIcon icon={faTrash} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </>
            )}

            {/* 使用重構後的模態框組件，添加了封鎖所有端口的選項 */}
            {isModalOpen && (
                <Modal
                    title={`Add new ${isIPv6 ? "IPv6" : "IPv4"} entry`}
                    onClose={handleModalClose}
                    onSubmit={handleAddItemSubmit}
                >
                    <div className="form-group">
                        <label htmlFor="ip-input">IP Address</label>
                        <input
                            id="ip-input"
                            type="text"
                            value={newIp}
                            onChange={(e) => setNewIp(e.target.value)}
                            placeholder={isIPv6 ? "2001:db8::" : "192.168.1.1"}
                        />
                    </div>
                    <div className="form-group">
                        <div className="checkbox-container">
                            <input
                                id="block-all-ports"
                                type="checkbox"
                                checked={blockAllPorts}
                                onChange={handleBlockAllPortsChange}
                            />
                            <label htmlFor="block-all-ports">Block all ports</label>
                        </div>
                    </div>
                    <div className="form-group">
                        <label htmlFor="port-input">Port</label>
                        <input
                            id="port-input"
                            type="text"
                            value={blockAllPorts ? "" : newPort}
                            onChange={(e) => setNewPort(e.target.value)}
                            placeholder="80"
                            disabled={blockAllPorts}
                        />
                        {blockAllPorts && <div className="port-placeholder">All ports (*)</div>}
                    </div>
                    <div className="form-info">
                        Adding to {listType === "black_list" ? "blacklist" : "whitelist"}.
                        {blockAllPorts && " All ports will be blocked for this IP."}
                    </div>
                </Modal>
            )}

            {isConfirmModalOpen && (
                <Modal
                    title="Confirm Deletion"
                    onClose={handleDeleteCancel}
                    onSubmit={handleDeleteConfirm}
                    submitLabel="Delete"
                >
                    <div className="confirm-delete">
                        <p>Are you sure you want to delete this entry?</p>
                        {itemToDelete && (
                            <div className="delete-item-details">
                                <div><strong>IP:</strong> {itemToDelete.ip}</div>
                                <div>
                                    <strong>Port:</strong> {itemToDelete.port === "0" || itemToDelete.port === 0 ? "All ports (*)" : itemToDelete.port}
                                </div>
                            </div>
                        )}
                        <div className="warning">This action cannot be undone.</div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default AccessControl;