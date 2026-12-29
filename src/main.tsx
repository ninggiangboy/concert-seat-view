import '@fontsource-variable/archivo/wdth.css'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import './styles.css'
import { SHOW } from './venue/venue'

document.documentElement.style.setProperty('--accent', SHOW.accent)
document.title = `${SHOW.title}, try a concert seat at National Stadium Singapore`

createRoot(document.getElementById('root')!).render(<App />)
