import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { initDB } from './db'

const root = createRoot(document.getElementById('root'))

initDB()
  .then(() => {
    root.render(
      <StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StrictMode>,
    )
  })
  .catch((err) => {
    console.error('Failed to initialize SQLite WASM database:', err)
    root.render(
      <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#AE3826' }}>
        <h2>Failed to Load Application</h2>
        <p>Could not initialize WebAssembly SQLite database. Please reload the page.</p>
      </div>
    )
  })
