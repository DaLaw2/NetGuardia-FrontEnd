// src/components/Sidebar.tsx - 使用 Tailwind CSS 版本
import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { motion } from 'framer-motion'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { 
  faTachometerAlt, 
  faChartBar, 
  faShieldAlt, 
  faRobot, 
  faBars,
  faHome
} from '@fortawesome/free-solid-svg-icons'

interface MenuItem {
  href: string
  icon: any
  label: string
}

const menuItems: MenuItem[] = [
  { 
    href: '/', 
    icon: faHome, 
    label: 'Home'
  },
  { 
    href: '/dashboard', 
    icon: faTachometerAlt, 
    label: 'Dashboard'
  },
  { 
    href: '/statistics', 
    icon: faChartBar, 
    label: 'Statistics'
  },
  { 
    href: '/access-control', 
    icon: faShieldAlt, 
    label: 'Access Control'
  },
  { 
    href: '/ai-detection', 
    icon: faRobot, 
    label: 'AI Detection'
  }
]

interface SidebarProps {
  children: React.ReactNode
}

export const Sidebar: React.FC<SidebarProps> = ({ children }) => {
  const router = useRouter()
  const [isCollapsed, setIsCollapsed] = useState(false)

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed)
  }

  // 檢查當前路徑是否為活動狀態
  const isActive = (href: string) => {
    if (href === '/') {
      return router.pathname === '/'
    }
    return router.pathname.startsWith(href)
  }

  const sidebarVariants = {
    expanded: { width: "240px" },
    collapsed: { width: "80px" }
  }

  const menuItemVariants = {
    expanded: { x: 0, opacity: 1 },
    collapsed: { x: -10, opacity: 0 }
  }

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar */}
      <motion.aside
        className="fixed top-0 left-0 h-screen bg-gradient-to-br from-slate-800 to-slate-700 text-white flex flex-col shadow-lg z-50 overflow-hidden"
        initial="expanded"
        animate={isCollapsed ? "collapsed" : "expanded"}
        variants={sidebarVariants}
        transition={{ duration: 0.3, ease: "easeInOut" }}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10 min-h-[70px]">
          {!isCollapsed && (
            <Link href="/" className="no-underline text-inherit">
              <motion.h1
                className="text-2xl font-bold text-blue-400 m-0 whitespace-nowrap"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                NetGuardia
              </motion.h1>
            </Link>
          )}
          <button 
            onClick={toggleSidebar} 
            className="bg-transparent border-none text-white cursor-pointer p-2 rounded-md flex items-center justify-center w-10 h-10 hover:bg-white/10 transition-colors duration-200"
          >
            <FontAwesomeIcon icon={faBars} />
          </button>
        </div>
        
        {/* Navigation Menu */}
        <nav className="flex-1 py-4 flex flex-col gap-2">
          {menuItems.map((item) => (
            <Link 
              key={item.href} 
              href={item.href} 
              className={`
                flex items-center no-underline transition-all duration-200 relative mx-2 rounded-lg
                ${isCollapsed 
                  ? 'px-2 py-2 justify-center h-12 w-12' 
                  : 'px-4 py-3'
                }
                ${isActive(item.href) 
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' 
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }
              `}
            >
              <div className="flex items-center justify-center flex-shrink-0 w-6 h-6">
                <FontAwesomeIcon icon={item.icon} className="text-lg" />
              </div>
              {!isCollapsed && (
                <motion.span
                  className="font-medium whitespace-nowrap overflow-hidden ml-3"
                  variants={menuItemVariants}
                  initial="expanded"
                  animate={isCollapsed ? "collapsed" : "expanded"}
                  transition={{ duration: 0.2 }}
                >
                  {item.label}
                </motion.span>
              )}
            </Link>
          ))}
        </nav>
      </motion.aside>
      
      {/* Main Content */}
      <div className={`flex-1 flex flex-col transition-all duration-300 ${isCollapsed ? 'ml-20' : 'ml-60'}`}>
        <section className="flex-1 p-8">
          <div className="max-w-full mx-auto">
            {children}
          </div>
        </section>
      </div>
    </div>
  )
}

export default Sidebar