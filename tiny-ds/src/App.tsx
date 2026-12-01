import { useEffect, useState } from 'react'
import { Button } from '@/components'
import './App.css'

type Theme = 'light' | 'dark'

function getInitialTheme(): Theme {
  const stored = window.localStorage.getItem('tds-theme')
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function App() {
  const [count, setCount] = useState(0)
  const [theme, setTheme] = useState<Theme>(() =>
    typeof window === 'undefined' ? 'light' : getInitialTheme(),
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('tds-theme', theme)
  }, [theme])

  return (
    <main className="app">
      <header className="app__header">
        <div className="app__top">
          <p className="app__eyebrow">tiny-ds</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTheme((value) => (value === 'light' ? 'dark' : 'light'))}
            aria-label="Toggle color theme"
          >
            Theme · {theme}
          </Button>
        </div>
        <h1>Design system playground</h1>
        <p className="app__lead">
          Color tokens follow Figma anatomy:{' '}
          <code>group / context / weight / state</code>.
        </p>
      </header>

      <section className="app__panel" aria-label="Button examples">
        <h2>Button</h2>
        <div className="app__row">
          <Button onClick={() => setCount((value) => value + 1)}>
            Primary · {count}
          </Button>
          <Button variant="secondary" size="sm">
            Secondary
          </Button>
          <Button disabled>Disabled</Button>
        </div>
        <p className="app__meta">
          Primary uses <code>--bg-lead-loud-*</code> / <code>--fg-inverted</code>
        </p>
      </section>
    </main>
  )
}

export default App
