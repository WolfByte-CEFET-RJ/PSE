import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './app/auth/AuthContext'
import { ProtectedRoute } from './app/auth/ProtectedRoute'
import { PERMISSIONS } from './app/auth/permissions'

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
import { AdminEventsPage } from './features/platform/management/pages/AdminEventsPage'
import { AdminUsersPage } from './features/platform/management/pages/AdminUsersPage'
import { AdminGestaoPage } from './features/platform/management/pages/AdminGestaoPage'
import { ApplicationSummaryPage } from './features/pse/pages/ApplicationSummaryPage'
import { ApplicantsListPage } from './features/pse/pages/ApplicantsListPage'
import { TraineeDynamicPage } from './features/pse/pages/TraineeDynamicPage'
import { ManagerDynamicPage } from './features/pse/pages/ManagerDynamicPage'
import { DynamicExecutionPage } from './features/pse/pages/DynamicExecutionPage'
import { TraineeInterviewPage } from './features/pse/pages/TraineeInterviewPage'
import { ManagerInterviewPage } from './features/pse/pages/ManagerInterviewPage'
import { ConductInterviewPage } from './features/pse/pages/ConductInterviewPage'
import { PseHistoryPage } from './features/pse/pages/PseHistoryPage'
import { PseEditionDetailsPage } from './features/pse/pages/PseEditionDetailsPage'
import { TraineeStatusPage } from './features/pse/pages/TraineeStatusPage'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/teste" element={<Teste />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/pse/inscricao" element={<ApplicationSummaryPage />} />
        <Route path="/pse/inscritos" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><ApplicantsListPage /></ProtectedRoute>} />
        <Route path="/pse/status" element={<TraineeStatusPage />} />
        <Route path="/dynamic" element={<TraineeDynamicPage />} />
        <Route path="/admin/dinamicas" element={<ProtectedRoute permission={PERMISSIONS.EVALUATE_CANDIDATE}><ManagerDynamicPage /></ProtectedRoute>} />
        <Route path="/admin/dinamicas/:id/execucao" element={<ProtectedRoute permission={PERMISSIONS.EVALUATE_CANDIDATE}><DynamicExecutionPage /></ProtectedRoute>} />
        <Route path="/interview" element={<TraineeInterviewPage />} />
        <Route path="/admin/entrevistas" element={<ProtectedRoute permission={PERMISSIONS.EVALUATE_CANDIDATE}><ManagerInterviewPage /></ProtectedRoute>} />
        <Route path="/admin/entrevistas/:id/conduzir" element={<ProtectedRoute permission={PERMISSIONS.EVALUATE_CANDIDATE}><ConductInterviewPage /></ProtectedRoute>} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/notificacoes" element={<NotificationsPage />} />
        <Route path="/admin" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminPage /></ProtectedRoute>} />
        <Route path="/admin/demandas" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminDemandsPage /></ProtectedRoute>} />
        <Route path="/admin/salas" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminRoomsPage /></ProtectedRoute>} />
        <Route path="/admin/equipe" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminTeamPage /></ProtectedRoute>} />
        <Route path="/admin/capacitacao" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminTrainingPage /></ProtectedRoute>} />
        <Route path="/admin/eventos" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminEventsPage /></ProtectedRoute>} />
        <Route path="/admin/usuarios" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminUsersPage /></ProtectedRoute>} />
        <Route path="/admin/gestao" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><AdminGestaoPage /></ProtectedRoute>} />
        <Route path="/admin/historico" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><PseHistoryPage /></ProtectedRoute>} />
        <Route path="/admin/historico/:edicao" element={<ProtectedRoute permission={PERMISSIONS.VIEW_ADMIN}><PseEditionDetailsPage /></ProtectedRoute>} />
      </Routes>
    </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>
)
