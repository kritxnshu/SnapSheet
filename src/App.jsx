import { lazy, Suspense, useEffect } from 'react';
import { ToastProvider } from './components/ui/Toasts';
import Home from './pages/Home';
import { useLocation } from './lib/router';

const Studio = lazy(() => import('./pages/Studio'));
const Passport = lazy(() => import('./pages/Passport'));
const FormPhoto = lazy(() => import('./pages/FormPhoto'));
const IdCopy = lazy(() => import('./pages/IdCopy'));

const TITLES = {
  '/': 'Snapsheet: passport photos, form uploads and print sheets',
  '/studio': 'Print studio | Snapsheet',
  '/passport': 'Passport and visa photos | Snapsheet',
  '/form-photo': 'Form photo and signature resizer | Snapsheet',
  '/id-copy': 'ID card copy | Snapsheet',
};

const PAGES = {
  '/studio': Studio,
  '/passport': Passport,
  '/form-photo': FormPhoto,
  '/id-copy': IdCopy,
};

function PageFallback() {
  return <div className="min-h-dvh bg-desk" aria-busy="true" />;
}

export default function App() {
  const { pathname } = useLocation();
  const route = pathname.replace(/\/+$/, '') || '/';

  useEffect(() => {
    document.title = TITLES[route] ?? TITLES['/'];
  }, [route]);

  const Page = PAGES[route] ?? Home;

  return (
    <ToastProvider>
      <Suspense fallback={<PageFallback />}><Page /></Suspense>
    </ToastProvider>
  );
}
