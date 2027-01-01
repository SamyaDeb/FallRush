import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import Home from './pages/Home';
import Join from './pages/Join';
import Privacy from './pages/Privacy';
import { captureRef } from './lib/waitlist';

const Guide = lazy(() => import('./pages/Guide'));

export default function App() {
  const loc = useLocation();
  // ?ref=CODE on any page: keep it in sessionStorage until the visitor joins
  useEffect(() => captureRef(loc.search), [loc.search]);
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<Home />} />{/* fallrush.fun/ is the lobby (web/app); this page moved here */}
      <Route path="/join" element={<Join />} />
      <Route path="/guide" element={<Suspense fallback={<div className="guide" />}><Guide /></Suspense>} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
