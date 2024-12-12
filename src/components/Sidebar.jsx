import React, { useState } from "react";
import { Link } from "react-router-dom";
import "../styles/Sidebar.css";
import MainContent from "./MainContent";

const Sidebar = () => {
    const [isCollapsed, setIsCollapsed] = useState(false);

    const toggleSidebar = () => {
        setIsCollapsed(!isCollapsed);
    };

    return (
        <div className={`layout ${isCollapsed ? 'collapsed' : ''}`}>
            <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
                <div className="sidebar-header">
                    {!isCollapsed && <h1 className="logo">NetGuardia</h1>}
                    <button onClick={toggleSidebar} className="toggle-button">
                        <i className="fa fa-align-justify"></i>
                    </button>
                </div>
                <nav className="menu">
                    <Link to="/" className="menu-item">
                        <i className="icon fa fa-home"></i>
                        <span className="menu-text">Home</span>
                    </Link>
                    <Link to="/websocket" className="menu-item">
                        <i className="icon fa fa-signal"></i>
                        <span className="menu-text">Data</span>
                    </Link>
                    <Link to="/list" className="menu-item">
                        <i className="icon fa fa-address-card"></i>
                        <span className="menu-text">List</span>
                    </Link>
                </nav>
            </aside>

            <div className="main-content">
                <section className="content-body">
                    <MainContent />
                </section>
            </div>
        </div>
    );
};

export default Sidebar;
