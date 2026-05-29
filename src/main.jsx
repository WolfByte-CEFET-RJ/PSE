import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'

import { Teste } from './features/Teste'
import { Login } from './features/auth/pages/Login'
import { ForgotPassword } from './features/auth/pages/ForgotPassword'
import { Signup } from './features/auth/pages/Signup'
import { HomePage } from './features/home/HomePage'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Teste/>} />
        <Route path="/login" element={<Login/>} />
        <Route path="/forgot" element={<ForgotPassword/>} />
        <Route path="/signup" element={<Signup/>} />
        <Route path="/home" element={<HomePage/>} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
