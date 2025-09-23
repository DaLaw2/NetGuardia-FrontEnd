// src/providers/HashRouterProvider.tsx
'use client'

import React, { createContext, useContext, ReactNode } from 'react'
import { useHash } from '../hooks/useHash'

interface HashRouterContextType {
  currentHash: string
  navigate: (path: string) => void
  setHash: (hash: string) => void
  removeHash: () => void
  isClient: boolean
}

const HashRouterContext = createContext<HashRouterContextType | undefined>(undefined)

export const useHashRouter = () => {
  const context = useContext(HashRouterContext)
  if (!context) {
    throw new Error('useHashRouter must be used within a HashRouterProvider')
  }
  return context
}

interface HashRouterProviderProps {
  children: ReactNode
}

export const HashRouterProvider: React.FC<HashRouterProviderProps> = ({ children }) => {
  const { hash, navigate, setHash, removeHash, isClient } = useHash()

  const value: HashRouterContextType = {
    currentHash: hash,
    navigate,
    setHash,
    removeHash,
    isClient
  }

  return (
    <HashRouterContext.Provider value={value}>
      {children}
    </HashRouterContext.Provider>
  )
}