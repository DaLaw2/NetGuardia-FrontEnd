'use client'

import React from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faExclamationTriangle } from '@fortawesome/free-solid-svg-icons'

interface ErrorDialogProps {
  error: Error
  resetErrorBoundary: () => void
}

const ErrorDialog: React.FC<ErrorDialogProps> = ({ error, resetErrorBoundary }) => {
  const handleClose = () => {
    window.location.href = '/'
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-slate-900 z-[9999]">
      <div className="bg-slate-800 border border-slate-700 rounded-md p-6 max-w-md w-full mx-4">
        <div className="flex items-center gap-3 mb-4">
          <FontAwesomeIcon icon={faExclamationTriangle} className="text-red-400 text-2xl" />
          <h2 className="text-xl font-semibold text-slate-100">Oops! Something went wrong</h2>
        </div>

        <div className="mb-6">
          <p className="text-slate-400 text-sm mb-3">
            We encountered an unexpected error. Here are the details:
          </p>
          <div className="bg-red-500/10 border border-red-500/30 rounded-md p-3">
            <code className="text-red-400 text-sm break-all">
              {error ? error.toString() : 'Something went wrong'}
            </code>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm rounded bg-slate-700 text-slate-300 hover:bg-slate-600 transition-colors"
          >
            Go Home
          </button>
          <button
            onClick={resetErrorBoundary}
            className="px-4 py-2 text-sm font-medium rounded bg-blue-500 hover:bg-blue-600 text-white transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    </div>
  )
}

export default ErrorDialog