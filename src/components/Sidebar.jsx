import React, {useState} from "react";
import {Link, Route, Routes} from "react-router-dom";
import "../styles/Sidebar.css";
import Dashboard from "./Dashboard.jsx";
import Statistics from "./Statistics.jsx";
import AccessControl from "./AccessControl.jsx";
import AIDetection from "./AIDetection.jsx";
import DashboardIcon from '@mui/icons-material/Dashboard';
import MenuIcon from '@mui/icons-material/Menu';
import DataThresholdingIcon from '@mui/icons-material/DataThresholding'
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';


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
                        <MenuIcon/>
                    </button>
                </div>
                <nav className="menu">
                    <Link to="/" className="menu-item">
                        <DashboardIcon className="icon"/>
                        <span className="menu-text">Dashboard</span>
                    </Link>
                    <Link to="/statistics" className="menu-item">
                        <DataThresholdingIcon className="icon"/>
                        <span className="menu-text">Statistics</span>
                    </Link>
                    <Link to="/access_control" className="menu-item">
                        <AdminPanelSettingsIcon className="icon"/>
                        <span className="menu-text">Access Control</span>
                    </Link>
                    <Link to="/ai_detection" className="menu-item">
                        <AdminPanelSettingsIcon className="icon"/>
                        <span className="menu-text">AI Detection</span>
                    </Link>
                </nav>
            </aside>
            <div className="main-content">
                <section className="content-body">
                    <div className="main-content">
                        <Routes>
                            <Route path="/" element={<Dashboard/>}/>
                            <Route path="/statistics" element={<Statistics/>}/>
                            <Route path="/access_control" element={<AccessControl/>}/>
                            <Route path="/ai_detection" element={<AIDetection/>}/>
                        </Routes>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default Sidebar;
