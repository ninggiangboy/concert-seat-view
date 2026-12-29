import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { syncWithAddressBar, useStore } from './store'
import { Overlay } from './ui/overlay'

const Scene = lazy(() => import('./scene/scene').then((m) => ({ default: m.Scene })))

const hasWebGL = () => {
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return <main className="notice"><h1>{title}</h1>{children}</main>
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <Notice title="The 3D scene did not load"><p>Check your connection, then reload the page.</p><button type="button" className="primary" onClick={() => location.reload()}>Reload</button></Notice>
  }
}

export function App() {
  const [supported] = useState(hasWebGL)
  const lost = useStore((s) => s.lost)
  useEffect(() => syncWithAddressBar(), [])
  if (!supported) return <Notice title="This browser has WebGL 2 turned off"><p>This page needs 3D graphics. Turn on hardware acceleration, or open it in a recent Chrome, Edge, Firefox or Safari.</p></Notice>
  if (lost) return <Notice title="Your device stopped the 3D scene"><p>The graphics card may be out of memory. Close some tabs and reload. Your seat is kept.</p><button type="button" className="primary" onClick={() => location.reload()}>Reload</button></Notice>
  return (
    <Guard>
      <Suspense fallback={null}><Scene /></Suspense>
      <Overlay />
    </Guard>
  )
}
