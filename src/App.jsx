import React, { useEffect, useState } from 'react';
import StorefrontApp from './components/StorefrontApp.jsx';
import AdminPanel from './components/AdminPanel.jsx';

export default function App() {
  const [route, setRoute] = useState(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'store'
  );

  useEffect(() => {
    const onPop = () => {
      setRoute(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (target) => {
    const path = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (route === 'admin') {
    return <AdminPanel onBackToStore={() => navigate('store')} />;
  }

  return <StorefrontApp onOpenAdmin={() => navigate('admin')} />;
}
