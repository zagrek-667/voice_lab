import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// GitHub Pages can serve the frontend, but it cannot run the Express API.
// Route API calls to a separately hosted backend, configured at build time.
const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const nativeFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const requestUrl = input instanceof Request ? input.url : String(input);
  if (requestUrl.startsWith('/api/')) {
    if (!apiBase) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            error:
              'La interfaz está desplegada, pero falta conectar el servidor de voz. Configura VITE_API_BASE_URL con la URL del backend seguro.',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    }
    const target = `${apiBase}${requestUrl}`;
    return nativeFetch(target, init);
  }
  return nativeFetch(input, init);
};

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('No se encontró el elemento raíz de VozStudio.');
createRoot(rootElement).render(<App />);
