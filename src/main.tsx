import { createRoot } from 'react-dom/client';
import App from './App';
import { loadSettings } from './db';
import './index.css';

const root = createRoot(document.getElementById('root')!);

// iPhone keeps Safari data and Home Screen data separately, so block entry in Safari.
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = (navigator as { standalone?: boolean }).standalone === true;

if (isIOS && !installed) {
  root.render(<div className="p-6 space-y-3"><h1 className="text-3xl font-bold">Install TITANScout first</h1>
    <p>In Safari, tap Share, then “Add to Home Screen”. Open TITANScout from the new icon.</p></div>);
} else {
  navigator.storage?.persist?.();
  loadSettings().then(() => root.render(<App />),
    () => root.render(<p className="p-6">Storage is unavailable. Leave private browsing and reopen the app.</p>));
}
