import { createRoot } from 'react-dom/client';
import QuestsApp from './quests/App.tsx';
import './index.css';

// HookLab UI (src/App.tsx) stays in the repo but is no longer mounted.
createRoot(document.getElementById('root')!).render(<QuestsApp />);
