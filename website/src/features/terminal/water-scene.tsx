import { useEffect, useRef } from 'react'

export function WaterScene() {
  const scene = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const root = scene.current
    const source = video.current
    const target = canvas.current
    if (!root || !source || !target) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const controller = new AbortController()
    const cleanup: (() => void)[] = []
    async function initialize() {
      if (reduced.matches || controller.signal.aborted) { source?.pause(); return }
      try {
        await source!.play()
        if (controller.signal.aborted) return
        const { renderWater } = await import('./water-renderer')
        if (!controller.signal.aborted) cleanup.push(renderWater(root!, source!, target!))
      } catch { root?.removeAttribute('data-interactive') }
    }
    function motionChanged() {
      for (const stop of cleanup.splice(0)) stop()
      root?.removeAttribute('data-interactive')
      if (reduced.matches) { source?.pause(); source?.load() }
      else void initialize()
    }
    reduced.addEventListener('change', motionChanged)
    void initialize()
    return () => { controller.abort(); for (const stop of cleanup) stop(); source.pause(); reduced.removeEventListener('change', motionChanged) }
  }, [])
  return <div ref={scene} data-testid="home-water-scene" className="water-scene" role="img" aria-label="Реалистичная чайная веточка в воде с пузырьками"><div className="water-media"><video ref={video} muted loop playsInline preload="metadata" poster="/media/tea-water-poster.png" aria-hidden="true"><source src="/media/tea-water.mp4" type="video/mp4" /></video><canvas ref={canvas} aria-hidden="true" /></div><i className="water-live-bubble bubble-one" /><i className="water-live-bubble bubble-two" /><i className="water-live-bubble bubble-three" /><span data-testid="home-scene-caption" className="scene-caption">Camellia sinensis<br /><span data-testid="home-span">Искусство быть в моменте</span></span></div>
}
