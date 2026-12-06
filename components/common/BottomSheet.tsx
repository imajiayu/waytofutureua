'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { ChevronDownIcon, ChevronUpIcon } from '@/components/icons'
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock'
import { cn } from '@/lib/utils'

interface BottomSheetProps {
  isOpen: boolean
  onClose: () => void
  children: React.ReactNode
  snapPoints?: number[] // Percentages of viewport height [min, mid, max]
  title?: string
  minimizedHint: string // Text to show when minimized
  hideWhenMinimized?: boolean // Hide completely when minimized (to show footer)
  expandTrigger?: number // Increment to trigger expand (used for external control)
  /** 收起态金色按钮右侧的窄按钮（如捐赠页「捐赠记录」），不传则金色按钮占满整行 */
  minimizedSecondaryAction?: { label: string; onClick: () => void }
}

// Constants
const NAV_BAR_HEIGHT = 64 // px - height of navigation bar
const MINIMIZED_HEIGHT = 64 // px - height of minimized button bar
const DRAG_THRESHOLD_RATIO = 0.1 // 10% of viewport height
const CTA_SHADOW = 'shadow-[0_4px_20px_-4px_rgba(0,0,0,0.2)]'

export default function BottomSheet({
  isOpen,
  onClose,
  children,
  snapPoints = [0.15, 1], // Two states: minimized and full
  title,
  minimizedHint,
  hideWhenMinimized = false,
  expandTrigger,
  minimizedSecondaryAction,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const [currentSnap, setCurrentSnap] = useState(0) // Start minimized
  const [isDragging, setIsDragging] = useState(false)
  const [startY, setStartY] = useState(0)
  const [currentY, setCurrentY] = useState(0)

  // Track viewport height in state so the sheet re-renders on viewport changes.
  // 关键：移动端弹出/收起输入法会改变 window.innerHeight 并触发 resize。
  // 若不把高度提到 state、跟随 resize 重算，收起输入法后展开态高度会卡在被
  // 输入法压缩时算出的「半屏」值（收起时没有别的东西触发本组件重渲染）。
  const [viewportHeight, setViewportHeight] = useState(0)
  useEffect(() => {
    const update = () => setViewportHeight(window.innerHeight)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // Calculate snap point in pixels
  const getSnapHeight = useCallback(
    (snapIndex: number) => {
      const vh = viewportHeight || window.innerHeight
      if (snapIndex === 1) {
        // Full screen: height to just below the navigation bar
        return vh - NAV_BAR_HEIGHT
      }
      // Minimized: fixed height for the button bar only
      return MINIMIZED_HEIGHT
    },
    [viewportHeight]
  )

  const isMinimized = currentSnap === 0
  const isExpanded = currentSnap === 1

  // Handle drag start
  const handleDragStart = useCallback((clientY: number) => {
    setIsDragging(true)
    setStartY(clientY)
    setCurrentY(clientY)
  }, [])

  // Handle drag end
  const handleDragEnd = useCallback(() => {
    setIsDragging(false)

    const dragDistance = currentY - startY
    const vh = window.innerHeight
    const dragThreshold = vh * DRAG_THRESHOLD_RATIO

    // Toggle between minimized and expanded based on drag direction
    if (dragDistance > dragThreshold) {
      // Dragged down - minimize
      setCurrentSnap(0)
    } else if (dragDistance < -dragThreshold) {
      // Dragged up - expand
      setCurrentSnap(1)
    }
  }, [currentY, startY])

  // Toggle between minimized and expanded
  const toggleSheet = useCallback(() => {
    setCurrentSnap((prev) => (prev === 0 ? 1 : 0))
  }, [])

  // External expand trigger
  useEffect(() => {
    if (expandTrigger && expandTrigger > 0) {
      setCurrentSnap(1)
    }
  }, [expandTrigger])

  // Mouse events
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      handleDragStart(e.clientY)
    },
    [handleDragStart]
  )

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      handleDragStart(e.touches[0].clientY)
    },
    [handleDragStart]
  )

  // Add/remove event listeners for drag
  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      setCurrentY(e.clientY)
    }

    const handleTouchMove = (e: TouchEvent) => {
      setCurrentY(e.touches[0].clientY)
    }

    const handleMouseUp = () => {
      handleDragEnd()
    }

    const handleTouchEnd = () => {
      handleDragEnd()
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    window.addEventListener('touchmove', handleTouchMove)
    window.addEventListener('touchend', handleTouchEnd)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', handleTouchEnd)
    }
  }, [isDragging, handleDragEnd])

  // Track mobile breakpoint for scroll lock
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const MOBILE_BREAKPOINT = 1024
    const check = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Lock body scroll when sheet is expanded (mobile only)
  useBodyScrollLock(isOpen && isExpanded && isMobile)

  // Focus sheet when expanded for accessibility
  useEffect(() => {
    if (isExpanded && sheetRef.current) {
      sheetRef.current.focus()
    }
  }, [isExpanded])

  if (!isOpen) return null

  // Hide completely when minimized and hideWhenMinimized is true
  const shouldHide = isMinimized && hideWhenMinimized

  const currentHeight = getSnapHeight(currentSnap)

  // Spring-like cubic bezier for smooth, bouncy animation
  const springTransition = 'cubic-bezier(0.32, 0.72, 0, 1)'

  // 拖拽时的偏移量
  const dragOffset = isDragging ? Math.max(0, currentY - startY) : 0

  return (
    <>
      {/* CTA Button - 在 Liquid Glass 上方，使用 calc 额外偏移 */}
      {isMinimized && !shouldHide && (
        <div
          className="fixed left-4 right-4 z-40 flex gap-2"
          style={{
            // iOS 26 Liquid Glass 地址栏比 safe-area 更高
            // 使用 calc 在 safe-area 基础上额外偏移 20px
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
          }}
        >
          <button
            type="button"
            className={cn(
              'flex min-w-0 flex-1 cursor-pointer select-none items-center justify-center rounded-3xl bg-ukraine-gold-500 py-4',
              CTA_SHADOW,
              // 右侧有按钮时宽度不够，乌克兰语长文案在 360px 屏放不下两侧箭头，只留左侧一个
              minimizedSecondaryAction ? 'gap-2 px-4' : 'gap-3 px-6'
            )}
            onClick={toggleSheet}
          >
            <ChevronUpIcon className="h-6 w-6 flex-shrink-0 text-ukraine-blue-900" />
            <span className="badge-text whitespace-nowrap text-lg font-bold text-ukraine-blue-900">
              {minimizedHint}
            </span>
            {!minimizedSecondaryAction && (
              <ChevronUpIcon className="h-6 w-6 flex-shrink-0 text-ukraine-blue-900" />
            )}
          </button>

          {minimizedSecondaryAction && (
            <button
              type="button"
              className={cn(
                'flex flex-shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-3xl bg-ukraine-blue-500 px-4 text-sm font-bold text-white active:bg-ukraine-blue-600',
                CTA_SHADOW
              )}
              onClick={minimizedSecondaryAction.onClick}
            >
              <span className="badge-text">{minimizedSecondaryAction.label}</span>
            </button>
          )}
        </div>
      )}

      {/* Sheet - 展开时覆盖屏幕，收起时向下滑出 */}
      <div
        ref={sheetRef}
        role={isExpanded ? 'dialog' : undefined}
        aria-modal={isExpanded || undefined}
        aria-hidden={isMinimized}
        tabIndex={-1}
        className="fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl bg-white outline-none"
        style={{
          height: `${currentHeight}px`,
          maxHeight: '95vh',
          // 用 translateY 实现向下滑动收起
          transform: isDragging
            ? `translateY(${dragOffset}px)`
            : isMinimized
              ? 'translateY(100%)'
              : 'translateY(0)',
          transition: isDragging ? 'none' : `transform 400ms ${springTransition}`,
          boxShadow: isExpanded
            ? '0 -8px 40px -12px rgba(0, 0, 0, 0.25), 0 -4px 16px -8px rgba(0, 0, 0, 0.1)'
            : 'none',
        }}
      >
        {/* Drag Handle - 向下箭头 */}
        <div
          className="cursor-pointer touch-none select-none"
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onClick={toggleSheet}
        >
          <div className="flex items-center justify-center pb-1 pt-2">
            <ChevronDownIcon className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        {/* Content */}
        <div className="overflow-y-auto bg-white" style={{ height: 'calc(100% - 28px)' }}>
          {children}
        </div>
      </div>
    </>
  )
}
