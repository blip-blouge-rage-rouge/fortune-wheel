import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ResultViewer } from './components/ResultViewer';
import { resultCodeFromHash } from './lib/resultLink';
import './fonts.css';
import './styles.css';

// #img=… — картинка результату, відкрита з Telegram у браузері (окрема сторінка без колеса).
const imgCode = resultCodeFromHash(location.hash);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {imgCode ? <ResultViewer code={imgCode} /> : <App />}
  </StrictMode>,
);
