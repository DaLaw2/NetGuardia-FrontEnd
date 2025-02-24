import React, { useState, useEffect, useContext } from "react"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import { AccessControlContext } from "../providers/AccessControlProvider";
import LoadingSpinner from "./LoadingSpinner";
import { putData, deleteData } from "../utils/connectionUtils";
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
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newIp, setNewIp] = useState("");
    const [newPort, setNewPort] = useState("");
    const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState(null);

    useEffect(() => {
        fetchList(isIPv6, listType, showBoundary);
        const interval = setInterval(() => {
            fetchList(isIPv6, listType, showBoundary);
        }, 10000);
        return () => clearInterval(interval);
    }, [isIPv6, listType]);

    useEffect(() => {
        const filtered = data.filter(({ ip }) =>
            ip.toLowerCase().includes(searchTerm.toLowerCase())
        );
        setFilteredData(filtered);
    }, [searchTerm, data]);

    const handleIPv4Click = () => setIsIPv6(false);
    const handleIPv6Click = () => setIsIPv6(true);
    const handleListTypeChange = (type) => setListType(type);
    const handleAddItemClick = () => setIsModalOpen(true);

    const handleAddItemSubmit = () => {
        if (!newIp.trim() || !newPort.trim()) {
            alert("Please enter a valid IP and Port.");
            return;
        }

        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        putData(
            url,
            `${newIp}:${newPort}`,
            () => {
                alert(`Successfully added: ${newIp}:${newPort}`);
                setIsModalOpen(false);
                setNewIp("");
                setNewPort("");
                fetchList(isIPv6, listType, showBoundary);
            },
            (error) => alert(`Failed to add item: ${error.message}`)
        );
    };

    const handleModalClose = () => {
        setIsModalOpen(false);
        setNewIp("");
        setNewPort("");
    };

    const handleDeleteClick = (ip, port) => {
        setItemToDelete({ ip, port });
        setIsConfirmModalOpen(true);
    };

    const handleDeleteConfirm = () => {
        if (!itemToDelete) return;

        const { ip, port } = itemToDelete;
        const formattedIp = isIPv6 ? `[${ip}]` : ip;  // 將 IPv6 IP 格式化為 [ip] 的形式
        const url = isIPv6 ? urls.access_control.ipv6[listType] : urls.access_control.ipv4[listType];

        deleteData(
            url,
            `${formattedIp}:${port}`,  // 使用格式化過的 IP 和 Port
            () => {
                alert(`Successfully deleted: ${formattedIp}:${port}`);
                fetchList(isIPv6, listType, showBoundary);
                setIsConfirmModalOpen(false);
                setItemToDelete(null);
            },
            (error) => {
                alert(`Failed to delete item: ${error.message}`);
                setIsConfirmModalOpen(false);
                setItemToDelete(null);
            }
        );
    };

    const handleDeleteCancel = () => {
        setIsConfirmModalOpen(false);
        setItemToDelete(null);
    };

    const flatData = filteredData.flatMap(({ ip, ports }) =>
        ports.map((port) => ({ ip, port }))
    );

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
                                onChange={(e) => setSearchTerm(e.target.value)}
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
                                className={`list-btn ${
                                    listType === "black_list" ? "active" : ""
                                }`}
                                onClick={() => handleListTypeChange("black_list")}
                            >
                                Black
                            </button>
                            <button
                                className={`list-btn ${
                                    listType === "white_list" ? "active" : ""
                                }`}
                                onClick={() => handleListTypeChange("white_list")}
                            >
                                White
                            </button>
                            <button className="action-btn" onClick={handleAddItemClick}>
                                <FontAwesomeIcon icon={faPlus} />
                            </button>
                        </div>
                    </div>
                    <div className="table-container">
                        {flatData.length === 0 ? (
                            <p>No data available</p>
                        ) : (
                            <table className="blacklist-table">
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
                                        <td>{ip}</td>
                                        <td>{port}</td>
                                        <td>
                                            <button
                                                className="delete-btn"
                                                onClick={() => handleDeleteClick(ip, port)}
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
            {isModalOpen && (
                <div className="modal">
                    <div className="modal-content">
                        <h2>Add new IP</h2>
                        <input
                            type="text"
                            value={newIp}
                            onChange={(e) => setNewIp(e.target.value)}
                            placeholder="Enter IP"
                        />
                        <input
                            type="text"
                            value={newPort}
                            onChange={(e) => setNewPort(e.target.value)}
                            placeholder="Enter Port"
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
            {isConfirmModalOpen && (
                <div className="modal">
                    <div className="modal-content">
                        <h2>Confirm Deletion</h2>
                        <p>Are you sure you want to delete</p>
                        <div className="modal-buttons">
                            <button className="modal-close" onClick={handleDeleteCancel}>
                                Cancel
                            </button>
                            <button className="modal-submit" onClick={handleDeleteConfirm}>
                                Confirm
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AccessControl;
