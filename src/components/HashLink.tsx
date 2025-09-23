// src/components/HashLink.tsx - Hash 版本的 Link 組件
'use client'

import { ReactNode } from "react"
import { useHashRouter } from "../providers/HashRouterProvider"

interface HashLinkProps {
  href: string
  children: ReactNode
  className?: string
  onClick?: () => void
}

export const HashLink: React.FC<HashLinkProps> = ({ 
  href, 
  children, 
  className = '',
  onClick 
}) => {
  const { navigate } = useHashRouter()

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    navigate(href)
    onClick?.()
  }

  return (
    <button
      onClick={handleClick}
      className={`cursor-pointer bg-transparent border-none text-inherit ${className}`}
    >
      {children}
    </button>
  )
}