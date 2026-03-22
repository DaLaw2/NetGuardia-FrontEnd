import React from 'react'

/** Pulsing bar skeleton */
function Bar({ className = '' }: { className?: string }) {
  return <div className={`bg-slate-200 dark:bg-slate-700 animate-pulse rounded-md ${className}`} />
}

/** Card skeleton — stat card with number + label */
export function CardSkeleton() {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-3">
      <Bar className="h-3 w-16 mb-3" />
      <Bar className="h-8 w-24 mb-2" />
      <Bar className="h-3 w-20" />
    </div>
  )
}

/** Table skeleton — fixed header text + 5 placeholder rows */
export function TableSkeleton({ columns = 5, rows = 5 }: { columns?: number; rows?: number }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-700">
            {Array.from({ length: columns }).map((_, i) => (
              <th key={i} className="text-left px-3 py-2">
                <Bar className="h-3 w-12" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r} className="border-b border-slate-200/50 dark:border-slate-700/50">
              {Array.from({ length: columns }).map((_, c) => (
                <td key={c} className="px-3 py-2">
                  <Bar className={`h-3 ${c === 0 ? 'w-16' : 'w-20'}`} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Chart skeleton — title bar + large placeholder area */
export function ChartSkeleton({ height = 'h-64' }: { height?: string }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700 p-3">
      <Bar className="h-4 w-32 mb-4" />
      <Bar className={`w-full ${height}`} />
    </div>
  )
}

/** Row of stat card skeletons */
export function StatRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}
