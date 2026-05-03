import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'

import Home from './pages/Home'
import ListaDinamicas from './pages/dinamicas/gestao/ListaDinamicas'
import Grupo from './pages/dinamicas/gestao/Grupo'
import Entrevistas from './pages/Entrevistas'
import Candidatos from './pages/dinamicas/gestao/Candidatos'
import Dinamicas from './pages/dinamicas/gestao/Dinamicas'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/ListaDinamicas" element={<ListaDinamicas />} />
        <Route path="/dinamicas" element={<Dinamicas/>} />
        <Route path="/grupo" element={<Grupo />} />
        <Route path="/entrevistas" element={<Entrevistas />} />
        <Route path="/candidatos" element={<Candidatos />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)