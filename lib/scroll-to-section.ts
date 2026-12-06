// 滚动落点的导航栏高度补偿（手动微调）。
// 桌面端 64 = Navigation 的 h-16，落点正好在两区块分界处（导航栏底边贴 section 顶边）。
// 移动端浏览器滚动时地址栏收起会多滚一段，用更大的偏移做静态补偿；按设备手动调这个值：
//   调大 → 滚动更少 → 标题下移、上方留白变多；调小 → 反之。
const NAV_OFFSET_DESKTOP = 64
const NAV_OFFSET_MOBILE = 112

/**
 * 平滑滚动到指定 id 的元素，顶部预留导航栏高度补偿，使目标区块顶边对齐到导航栏底边。
 * 供首页「跳到项目 / 跳到合规」等锚点按钮复用。
 */
export function scrollToElementById(elementId: string) {
  const element = document.getElementById(elementId)
  if (!element) return
  const navHeight = window.matchMedia('(max-width: 767px)').matches
    ? NAV_OFFSET_MOBILE
    : NAV_OFFSET_DESKTOP
  const offsetPosition = element.getBoundingClientRect().top + window.pageYOffset - navHeight
  window.scrollTo({ top: offsetPosition, behavior: 'smooth' })
}

const TRACKED_SCROLL_DURATION_MS = 700

/**
 * 平滑滚动到指定 id 的元素，顶部留白取元素自身的 scroll-margin-top。
 *
 * 和 scrollToElementById 的区别：原生 smooth 只在起点算一次落点，这里每帧重新读取目标位置。
 * 用于滚动途中上方内容会变高变矮的页面，如捐赠页顶部项目卡片在下滑时自动收起，
 * 原生 smooth 会因此滚过头约 270px。用户触摸或滚轮介入时立即停止，不跟用户抢。
 */
export function scrollToElementByIdTracked(elementId: string) {
  const element = document.getElementById(elementId)
  if (!element) return
  const margin = parseFloat(getComputedStyle(element).scrollMarginTop) || 0
  const targetTop = () => element.getBoundingClientRect().top + window.scrollY - margin

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: targetTop(), behavior: 'instant' })
    return
  }

  const startY = window.scrollY
  const startTime = performance.now()
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('wheel', stop)
    window.removeEventListener('touchstart', stop)
  }
  window.addEventListener('wheel', stop, { passive: true })
  window.addEventListener('touchstart', stop, { passive: true })

  const step = (now: number) => {
    const t = Math.min(1, (now - startTime) / TRACKED_SCROLL_DURATION_MS)
    const eased = 1 - (1 - t) ** 3 // easeOutCubic
    window.scrollTo({ top: startY + (targetTop() - startY) * eased, behavior: 'instant' })
    if (t < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  frame = requestAnimationFrame(step)
}
