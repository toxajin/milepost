import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '../web/app/style.css';
import '../web/app/guide.css';
import '../web/app/maps.css';
import '../web/app/tour.css';
import Page from '../web/app/page';
createRoot(document.getElementById('root')!).render(<Page />);
