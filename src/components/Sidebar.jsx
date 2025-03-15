import React, {useState} from "react";
import {Link, Route, Routes} from "react-router-dom";
import "../styles/Sidebar.css";
import Dashboard from "./Dashboard.jsx";
import Statistics from "./Statistics.jsx";
import AccessControl from "./AccessControl.jsx";
import AIDetection from "./AIDetection.jsx";
import DashboardIcon from '@mui/icons-material/Dashboard';
import MenuIcon from '@mui/icons-material/Menu';
import DataThresholdingIcon from '@mui/icons-material/DataThresholding';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import {motion} from "framer-motion";

const Sidebar = () => {
    const [isCollapsed, setIsCollapsed] = useState(false);

    const toggleSidebar = () => {
        setIsCollapsed(!isCollapsed);
    };

    const sidebarVariants = {
        expanded: {width: "240px"},
        collapsed: {width: "95px"}
    };

    const menuItemVariants = {
        expanded: {x: 0, opacity: 1},
        collapsed: {x: -10, opacity: 0}
    };

    return (
        <div className={`layout ${isCollapsed ? 'collapsed' : ''}`}>
            <motion.aside
                className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}
                initial="expanded"
                animate={isCollapsed ? "collapsed" : "expanded"}
                variants={sidebarVariants}
                transition={{duration: 0.3, ease: "easeInOut"}}
            >
                <div className="sidebar-header">
                    {!isCollapsed && (
                        <Link to="/" className="logo-link">
                            <motion.h1
                                className="logo"
                                initial={{opacity: 0}}
                                animate={{opacity: 1}}
                                exit={{opacity: 0}}
                                transition={{duration: 0.3}}
                            >
                                NetGuardia
                            </motion.h1>
                        </Link>
                    )}
                    <button onClick={toggleSidebar} className="toggle-button">
                        <MenuIcon/>
                    </button>
                </div>
                <nav className="menu">
                    <Link to="/" className="menu-item">
                        <div className="icon-container">
                            <DashboardIcon className="icon"/>
                        </div>
                        <motion.span
                            className="menu-text"
                            variants={menuItemVariants}
                            initial="expanded"
                            animate={isCollapsed ? "collapsed" : "expanded"}
                            transition={{duration: 0.2}}
                        >
                            Dashboard
                        </motion.span>
                    </Link>
                    <Link to="/statistics" className="menu-item">
                        <div className="icon-container">
                            <DataThresholdingIcon className="icon"/>
                        </div>
                        <motion.span
                            className="menu-text"
                            variants={menuItemVariants}
                            initial="expanded"
                            animate={isCollapsed ? "collapsed" : "expanded"}
                            transition={{duration: 0.2}}
                        >
                            Statistics
                        </motion.span>
                    </Link>
                    <Link to="/access_control" className="menu-item">
                        <div className="icon-container">
                            <AdminPanelSettingsIcon className="icon"/>
                        </div>
                        <motion.span
                            className="menu-text"
                            variants={menuItemVariants}
                            initial="expanded"
                            animate={isCollapsed ? "collapsed" : "expanded"}
                            transition={{duration: 0.2}}
                        >
                            Access Control
                        </motion.span>
                    </Link>
                    <Link to="/ai_detection" className="menu-item">
                        <div className="icon-container">
                            <SmartToyIcon className="icon"/>
                        </div>
                        <motion.span
                            className="menu-text"
                            variants={menuItemVariants}
                            initial="expanded"
                            animate={isCollapsed ? "collapsed" : "expanded"}
                            transition={{duration: 0.2}}
                        >
                            AI Detection
                        </motion.span>
                    </Link>
                </nav>
            </motion.aside>
            <div className="main-content">
                <section className="content-body">
                    <div className="content-container">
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