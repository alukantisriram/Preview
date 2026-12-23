import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Home } from './pages/Home';

// The Builder (Monaco wrapper, steps/file tree, preview) is split out of the Home bundle
// and prefetched once the browser is idle, so navigating to it is still instant.
const loadBuilder = () => import('./pages/Builder');
const Builder = lazy(() => loadBuilder().then((m) => ({ default: m.Builder })));

function prefetchWhenIdle(load: () => Promise<unknown>) {
  const run = () => void load();
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(run);
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 1000);
  return () => clearTimeout(id);
}

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-base)' }}>
      <div className="accent-spinner" />
    </div>
  );
}

function App() {
  useEffect(() => prefetchWhenIdle(loadBuilder), []);

  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/builder" element={<Builder />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
