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
import { ProfilePage } from './features/platform/profile/pages/ProfilePage'
import { NotificationsPage } from './features/platform/notifications/pages/NotificationsPage'
import { AdminPage } from './features/platform/management/pages/AdminPage'
import { AdminDemandsPage } from './features/platform/management/pages/AdminDemandsPage'
import { AdminRoomsPage } from './features/platform/management/pages/AdminRoomsPage'
import { AdminTeamPage } from './features/platform/management/pages/AdminTeamPage'
import { AdminTrainingPage } from './features/platform/management/pages/AdminTrainingPage'
import { AdminUsersPage } from './features/platform/management/pages/AdminUsersPage'
import { AdminGestaoPage } from './features/platform/management/pages/AdminGestaoPage'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/teste" element={<Teste />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/notificacoes" element={<NotificationsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/demandas" element={<AdminDemandsPage />} />
        <Route path="/admin/salas" element={<AdminRoomsPage />} />
        <Route path="/admin/equipe" element={<AdminTeamPage />} />
        <Route path="/admin/capacitacao" element={<AdminTrainingPage />} />
        <Route path="/admin/usuarios" element={<AdminUsersPage />} />
        <Route path="/admin/gestao" element={<AdminGestaoPage />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
