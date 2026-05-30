import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'

import { Teste } from './features/Teste'
import { Login } from './features/auth/pages/Login'
import { ForgotPassword } from './features/auth/pages/ForgotPassword'
import { Signup } from './features/auth/pages/Signup'
import { HomePage } from './features/platform/home/pages/HomePage'
import { AgendaPage } from './features/platform/agenda/pages/AgendaPage'
// import { ProfilePage } from './features/platform/profile/pages/ProfilePage'
/* import { NotificationsPage } from './features/platform/notifications/pages/NotificationsPage'
import { AdminPage } from './features/plataform/management/pages/AdminPage' */

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage/>} />
        <Route path="/login" element={<Login/>} />
        <Route path="/forgot" element={<ForgotPassword/>} />
        <Route path="/signup" element={<Signup/>} />
        <Route path="/teste" element={<Teste/>} />
        <Route path="/home" element={<HomePage/>} />
        <Route path="/agenda" element={<AgendaPage/>} />
        {/* <Route path="/perfil" element={<ProfilePage/>} /> */}
        {/* <Route path="/notificacoes" element={<NotificationsPage/>} /> */}
       {/*  <Route path="/admin" element={<AdminPage/>} /> */}
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
