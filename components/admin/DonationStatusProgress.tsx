'use client'

import {
  DISPLAY_FLOW_STATUSES,
  type DonationStatus,
  getNextAllowedStatuses,
  isRefundPending,
  isRefundStatus,
} from '@/lib/donation-status'

interface DonationStatusProgressProps {
  currentStatus: string
  onStatusSelect?: (status: string) => void
  selectedStatus?: string
}

const NORMAL_FLOW_STATUSES = DISPLAY_FLOW_STATUSES.map((status) => ({
  key: status,
  label: status.charAt(0).toUpperCase() + status.slice(1),
}))

export default function DonationStatusProgress({
  currentStatus,
  onStatusSelect,
  selectedStatus,
}: DonationStatusProgressProps) {
  const currentIndex = NORMAL_FLOW_STATUSES.findIndex((s) => s.key === currentStatus)
  const allowedNextStatuses = getNextAllowedStatuses(currentStatus as DonationStatus)

  const getStatusState = (
    status: string,
    index: number
  ): 'completed' | 'current' | 'next' | 'future' => {
    if (index < currentIndex) return 'completed'
    if (status === currentStatus) return 'current'
    if (allowedNextStatuses.includes(status as DonationStatus)) return 'next'
    return 'future'
  }

  const getStatusStyles = (
    state: 'completed' | 'current' | 'next' | 'future',
    isSelected: boolean
  ) => {
    if (state === 'completed') {
      return {
        circle: 'bg-green-500 text-white border-green-500',
        label: 'text-green-700',
        line: 'bg-green-500',
      }
    }
    if (state === 'current') {
      return {
        circle: isSelected
          ? 'bg-blue-600 text-white border-blue-600 ring-4 ring-blue-200'
          : 'bg-blue-600 text-white border-blue-600',
        label: 'text-blue-700 font-semibold',
        line: 'bg-gray-300',
      }
    }
    if (state === 'next') {
      return {
        circle: isSelected
          ? 'bg-blue-100 text-blue-700 border-blue-500 ring-4 ring-blue-200 cursor-pointer hover:bg-blue-200'
          : 'bg-white text-blue-600 border-blue-500 cursor-pointer hover:bg-blue-50',
        label: 'text-blue-600 font-medium',
        line: 'bg-gray-300',
      }
    }
    // future
    return {
      circle: 'bg-gray-100 text-gray-400 border-gray-300 cursor-not-allowed',
      label: 'text-gray-400',
      line: 'bg-gray-300',
    }
  }

  return (
    <div className="py-4 sm:py-6">
      <div className="flex items-center justify-between overflow-x-auto px-1 py-2">
        {NORMAL_FLOW_STATUSES.map((status, index) => {
          const state = getStatusState(status.key, index)
          const isClickable = state === 'next' && onStatusSelect
          const isSelected = selectedStatus === status.key
          const styles = getStatusStyles(state, isSelected)
          const isLast = index === NORMAL_FLOW_STATUSES.length - 1

          return (
            <div key={status.key} className="flex flex-1 items-center">
              <div className="relative flex flex-col items-center">
                {/* Circle */}
                <button
                  type="button"
                  onClick={() => isClickable && onStatusSelect(status.key)}
                  disabled={!isClickable}
                  className={`z-10 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200 sm:h-10 sm:w-10 ${styles.circle} `}
                  title={
                    state === 'completed'
                      ? 'Completed'
                      : state === 'current'
                        ? 'Current status'
                        : state === 'next'
                          ? 'Click to select this status'
                          : 'Not available yet'
                  }
                >
                  {state === 'completed' ? (
                    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                      <path
                        fillRule="evenodd"
                        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </button>

                {/* Label */}
                <span
                  className={`mt-1 whitespace-nowrap text-center text-[10px] sm:mt-2 sm:text-xs ${styles.label}`}
                >
                  {status.label}
                </span>
              </div>

              {/* Connecting Line */}
              {!isLast && (
                <div className="relative -top-4 mx-1 h-0.5 min-w-4 flex-1 sm:-top-5 sm:mx-2">
                  <div className={`h-full ${styles.line}`} />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Special Status Info - shown for refund statuses or failed */}
      {(isRefundStatus(currentStatus as DonationStatus) || currentStatus === 'failed') && (
        <div className="mt-6 rounded-lg border-2 border-orange-300 bg-orange-50 p-4">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${
                isRefundPending(currentStatus as DonationStatus)
                  ? 'bg-orange-100 text-orange-800 ring-2 ring-orange-400'
                  : currentStatus === 'refunded'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-red-200 text-red-800'
              } `}
            >
              {currentStatus.toUpperCase().replace('_', ' ')}
            </span>
            <span className="text-sm text-gray-700">
              {isRefundPending(currentStatus as DonationStatus) &&
                'This donation is being refunded'}
              {currentStatus === 'refunded' && 'This donation has been refunded'}
              {currentStatus === 'failed' && 'Payment failed'}
            </span>
          </div>

          {/* refunding → refunded lies outside the normal flow above, so it gets its own control */}
          {onStatusSelect && allowedNextStatuses.includes('refunded') && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-orange-200 pt-3">
              <p className="text-xs text-gray-600">
                The refund was not completed automatically. Once you have refunded the donor
                yourself, mark it as refunded. The donor will be emailed.
              </p>
              <button
                type="button"
                onClick={() => onStatusSelect('refunded')}
                className={`whitespace-nowrap rounded-md border-2 px-3 py-1.5 text-sm font-medium transition-colors ${
                  selectedStatus === 'refunded'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-blue-500 bg-white text-blue-600 hover:bg-blue-50'
                }`}
              >
                Mark as Refunded
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
