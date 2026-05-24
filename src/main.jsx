import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'

import { DynamicDashboard } from './features/events/dynamic/pages/DynamicDashboard'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DynamicDashboard/>} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
