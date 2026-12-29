// MIT, hemreduru. A viewport-scrolled section with a top: 0 sticky stage.
export const clamp = value => Math.max(0, Math.min(1, value))

export function progress(top, trackHeight, stageHeight) {
  const travel = trackHeight - stageHeight
  return travel > 0 ? clamp(-top / travel) : 1
}

export function beat(p, from, to) {
  if (to <= from) throw new RangeError('End must follow start')
  const t = clamp((p - from) / (to - from))
  return t * t * (3 - 2 * t)
}

// Mount after both elements exist. Call dispose when the view is removed.
export function mountScene(track, stage, paint) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = null, live = true, visible = true
  function render() {
    frame = null
    if (!live || !visible || document.hidden) return
    const { top, height } = track.getBoundingClientRect()
    const { width, height: view } = stage.getBoundingClientRect()
    if (width && view) paint(motion.matches ? 1 : progress(top, height, view),
      { width, height: view, reduced: motion.matches })
  }
  function refresh() {
    if (live && visible && frame === null && !document.hidden)
      frame = requestAnimationFrame(render)
  }
  function onScroll() {
    if (!motion.matches) refresh()
  }
  const size = typeof ResizeObserver === 'function' && new ResizeObserver(refresh)
  const observer = typeof IntersectionObserver === 'function' &&
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting
      if (visible) refresh()
    })
  function dispose() {
    live = false
    if (frame !== null) cancelAnimationFrame(frame)
    if (size) size.disconnect()
    if (observer) observer.disconnect()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', refresh)
    window.removeEventListener('pageshow', refresh)
    document.removeEventListener('visibilitychange', refresh)
    motion.removeEventListener('change', refresh)
  }
  try {
    if (size) { size.observe(track); size.observe(stage) }
    if (observer) observer.observe(track)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    motion.addEventListener('change', refresh)
    document.fonts?.ready.then(refresh)
    render()
    return { refresh, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
