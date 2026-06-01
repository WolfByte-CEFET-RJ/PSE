# Documentação da Plataforma PSE

> Documento consolidado a partir de `Resumo1.md`, `Resumo2.md` e `RBAC no PSE.txt`.  
> Integra visão de produto, arquitetura, perfis, fluxo de etapas e implementação de RBAC.

---

## 1. Visão Geral

O projeto é uma **plataforma única de gestão de eventos internos**, construída com React, Vite e TailwindCSS. O foco inicial é o **PSE (Processo Seletivo)**, mas a arquitetura já contempla expansão para outros contextos organizacionais: reuniões, workshops, treinamentos, hackathons e eventos rápidos.

> O PSE **não** é o sistema inteiro. Ele é apenas um tipo de evento complexo que roda **dentro** da plataforma como um workspace contextual.

A plataforma é modular e baseada em:

- Design System reutilizável
- Arquitetura por domínio/features
- RBAC (Role-Based Access Control)
- Dashboards dinâmicos por perfil
- Workflow de candidatos com múltiplas etapas
- Sistema de eventos, avaliações e agendas

---

## 2. Conceito Central — Workspaces e Contextos

A plataforma funciona com base no conceito de **workspaces**. Cada workspace representa um evento ou contexto independente:

```
Plataforma
 ├── PSE 2026
 ├── Workshop React
 ├── Reunião Backend
 ├── Treinamento IEEE
 └── Evento interno
```

Cada workspace pode possuir: agenda, participantes, métricas, tarefas, avaliações, permissões, progresso, arquivos, reuniões e analytics.

### Tipos de Evento

| Tipo | Exemplos | Características |
|------|----------|-----------------|
| **Simples** | Reunião, call, workshop rápido | Data, descrição, participantes, link, lembrete |
| **Complexo** | PSE, Hackathon, Programa de Treinamento | Múltiplas etapas, dashboard, avaliações, analytics, múltiplos perfis |

O PSE é um **evento complexo temporário** — possui início, fim, etapas e progressão definidas.

---

## 3. Objetivo da Plataforma

Centralizar em um único sistema:

- Candidatos e inscrições
- Dinâmicas em grupo
- Entrevistas individuais
- Case e capacitação
- Avaliações e feedbacks
- Agendas e cronogramas
- Grupos e equipes
- Métricas e analytics
- Controle de permissões

**Objetivo futuro:** transformar o sistema em uma plataforma organizacional completa, capaz de gerenciar equipes, reuniões, treinamentos, eventos, tarefas e acompanhamento interno.

---

## 4. Fluxo do PSE — Etapas

```
1. Inscrição
    ↓
2. Dinâmica em Grupo
    ↓
3. Entrevista Individual
    ↓
4. Case / Capacitação
    ↓
Resultado Final
```

### Etapa 1 — Inscrição

A etapa mais simples. Não há upload de documentos nem escolha de horário pelo candidato.

| Perfil | Ações |
|--------|-------|
| **Trainee** | Criar conta, preencher formulário, editar inscrição, acompanhar status |
| **Gestor** | Abrir/fechar inscrições, visualizar/filtrar inscritos, aprovar/reprovar, exportar dados |
| **Admin** | Tudo + gerenciar permissões + manutenção |

---

### Etapa 2 — Dinâmica em Grupo

Primeiro módulo complexo do sistema.

| Perfil | Ações |
|--------|-------|
| **Trainee** | Escolher data, reagendar com justificativa, acompanhar status, receber feedback |
| **Avaliador** | Visualizar e avaliar grupos, acompanhar progresso, preencher notas |
| **Gestor** | Criar dinâmica, sortear grupos, mover candidatos/participantes, definir líderes, atribuir avaliadores, iniciar/finalizar dinâmica, visualizar métricas |
| **Admin** | Tudo |

---

### Etapa 3 — Entrevista Individual

Estruturalmente mais simples que a dinâmica.

| Perfil | Ações |
|--------|-------|
| **Trainee** | Marcar/reagendar entrevista, visualizar horário, acompanhar status |
| **Avaliador** | Visualizar perguntas, preencher respostas/avaliações, atribuir notas, escrever feedback |
| **Gestor** | Criar slots, atribuir entrevistadores, visualizar agenda, criar templates de perguntas, liberar resultados |
| **Admin** | Tudo |

---

### Etapa 4 — Case / Capacitação

O módulo mais completo da plataforma. Baseado no sistema legado já existente.

| Perfil | Ações |
|--------|-------|
| **Trainee** | Visualizar agenda e treinamentos, acompanhar progresso, enviar demandas, visualizar materiais |
| **Avaliador / Tutor** | Acompanhar trainees, visualizar progresso, registrar avaliações, controlar presença |
| **Gestor** | Criar treinamentos e agenda, controlar sala/presença, gerenciar usuários, visualizar métricas, gerar relatórios |
| **Admin** | Tudo |

---

## 5. Perfis e RBAC

### 5.1 Perfis do Sistema

| Perfil | Descrição |
|--------|-----------|
| **Trainee** | Candidato do processo. Permissões limitadas ao próprio progresso. |
| **Avaliador** | Avalia dinâmicas, entrevistas e case. Sem gestão operacional. |
| **Gestor** | Responsável operacional. Gerencia eventos, participantes e métricas. |
| **Admin** | Acesso total. Controla permissões, configurações globais e manutenção. |

> A arquitetura deve permitir a criação de novos perfis futuramente sem quebrar o sistema.

---

### 5.2 O que é RBAC e por que aplicá-lo

O sistema utiliza **RBAC baseado em permissões**, não em verificações de role diretas no código. A distinção fundamental é:

- `role` → compõe permissões
- `permission` → controla o acesso

**O que evitar:**
```js
// ❌ Errado — espalha regra de role no código
if (role === 'gestor') { ... }
```

**O que fazer:**
```jsx
// ✅ Correto — controle por permissão explícita
<Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
  <button>Criar Dinâmica</button>
</Can>
```

As permissões controlam: rotas, páginas, componentes, ações, menus e botões.

---

### 5.3 Estrutura de Arquivos do RBAC

O RBAC deve residir inteiramente em `src/app/auth/`, **não** dentro de `features/auth`. A separação de responsabilidades é:

| Módulo | Responsabilidade |
|--------|-----------------|
| `auth` | Quem é o usuário |
| `roles` | Qual papel ele tem |
| `permissions` | O que ele pode fazer |
| `guards` | Como o front bloqueia rotas, menus, botões e ações |

```
src/
├── app/
│   ├── auth/
│   │   ├── permissions.js       ← lista de permissões
│   │   ├── roles.js             ← roles e mapeamento para permissões
│   │   ├── AuthContext.jsx      ← provider de sessão
│   │   ├── useAuth.js           ← hook de acesso ao contexto
│   │   ├── usePermissions.js    ← hook auxiliar de permissões
│   │   ├── Can.jsx              ← componente de guard declarativo
│   │   └── ProtectedRoute.jsx   ← guard de rota
│   ├── providers/
│   │   └── AppProviders.jsx
│   └── router/
│       └── routes.jsx
├── features/
│   ├── auth/
│   ├── platform/
│   └── pse/
```

---

### 5.4 Implementação Passo a Passo

#### Passo 1 — Definir permissões

```js
// src/app/auth/permissions.js
export const PERMISSIONS = {
  VIEW_HOME:          'view_home',
  VIEW_AGENDA:        'view_agenda',
  VIEW_DEMANDS:       'view_demands',
  VIEW_PROFILE:       'view_profile',

  VIEW_DYNAMIC:       'view_dynamic',
  MANAGE_DYNAMIC:     'manage_dynamic',

  VIEW_INTERVIEW:     'view_interview',
  MANAGE_INTERVIEW:   'manage_interview',

  VIEW_CASE:          'view_case',
  MANAGE_CASE:        'manage_case',

  EVALUATE_CANDIDATE: 'evaluate_candidate',
  VIEW_METRICS:       'view_metrics',
  MANAGE_USERS:       'manage_users',
}
```

---

#### Passo 2 — Mapear roles para permissões

```js
// src/app/auth/roles.js
import { PERMISSIONS } from './permissions'

export const ROLES = {
  TRAINEE:  'trainee',
  AVALIADOR: 'avaliador',
  GESTOR:   'gestor',
  ADMIN:    'admin',
}

export const ROLE_PERMISSIONS = {
  [ROLES.TRAINEE]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_DEMANDS,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
  ],
  [ROLES.AVALIADOR]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
    PERMISSIONS.EVALUATE_CANDIDATE,
  ],
  [ROLES.GESTOR]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_DEMANDS,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.MANAGE_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.MANAGE_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
    PERMISSIONS.MANAGE_CASE,
    PERMISSIONS.VIEW_METRICS,
  ],
  [ROLES.ADMIN]: Object.values(PERMISSIONS),
}
```

---

#### Passo 3 — Criar o AuthContext

```jsx
// src/app/auth/AuthContext.jsx
import { createContext, useContext, useMemo, useState } from 'react'
import { ROLE_PERMISSIONS, ROLES } from './roles'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user] = useState({
    id: '1',
    name: 'Rafael',
    role: ROLES.TRAINEE,
  })

  const permissions = ROLE_PERMISSIONS[user.role] ?? []

  const value = useMemo(() => ({
    user,
    permissions,
    hasPermission: (permission) => permissions.includes(permission),
    hasAnyPermission: (items) => items.some((item) => permissions.includes(item)),
  }), [user, permissions])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }

  return context
}
```

---

#### Passo 4 — Componente `Can` (guard declarativo)

```jsx
// src/app/auth/Can.jsx
import { useAuth } from './AuthContext'

export function Can({ permission, children, fallback = null }) {
  const { hasPermission } = useAuth()

  if (!hasPermission(permission)) {
    return fallback
  }

  return children
}
```

**Uso:**
```jsx
<Can permission={PERMISSIONS.MANAGE_DYNAMIC}>
  <button>Criar Dinâmica</button>
</Can>
```

---

#### Passo 5 — Proteger rotas

```jsx
// src/app/auth/ProtectedRoute.jsx
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function ProtectedRoute({ permission, children }) {
  const { hasPermission } = useAuth()

  if (!hasPermission(permission)) {
    return <Navigate to="/" replace />
  }

  return children
}
```

---

#### Passo 6 — Aplicar no router

```jsx
// src/app/router/routes.jsx

<Route
  path="/agenda"
  element={
    <ProtectedRoute permission={PERMISSIONS.VIEW_AGENDA}>
      <AgendaPage />
    </ProtectedRoute>
  }
/>

<Route
  path="/pse/dynamic/manage"
  element={
    <ProtectedRoute permission={PERMISSIONS.MANAGE_DYNAMIC}>
      <DynamicManagementPage />
    </ProtectedRoute>
  }
/>
```

---

#### Passo 7 — Filtrar navegação e BottomNavigation

```js
export const navigationItems = [
  { label: 'Home',     value: 'home',    route: '/',        permission: PERMISSIONS.VIEW_HOME,    icon: <HomeIcon /> },
  { label: 'Agenda',   value: 'agenda',  route: '/agenda',  permission: PERMISSIONS.VIEW_AGENDA,  icon: <CalendarIcon /> },
  { label: 'Demandas', value: 'tasks',   route: '/demandas',permission: PERMISSIONS.VIEW_DEMANDS, icon: <TaskIcon /> },
  { label: 'Perfil',   value: 'profile', route: '/perfil',  permission: PERMISSIONS.VIEW_PROFILE, icon: <ProfileIcon /> },
]
```

```jsx
const { hasPermission } = useAuth()

const visibleItems = navigationItems.filter(
  (item) => !item.permission || hasPermission(item.permission)
)
```

---

### 5.5 Ordem Ideal de Implementação

1. Criar `permissions.js`
2. Criar `roles.js`
3. Criar `AuthProvider`
4. Envolver a app no provider (`main.jsx`)
5. Criar `Can`
6. Criar `ProtectedRoute`
7. Proteger 2 ou 3 rotas principais
8. Filtrar navegação e botões

> Implementar RBAC completo está previsto para a **Etapa 4** do fluxo de construção.

---

## 6. Arquitetura Frontend

### 6.1 Stack

- **React** — biblioteca principal
- **Vite** — bundler e dev server
- **TailwindCSS** — utilitários de estilo

### 6.2 Estrutura de Pastas Ideal

```
src/
│
├── app/
│   ├── layouts/
│   ├── router/
│   ├── providers/
│   └── config/
│
├── components/
│   ├── ui/           ← componentes atômicos, sem regra de negócio
│   ├── composed/     ← composições de componentes UI
│   └── feedback/
│
├── features/
│   ├── auth/
│   ├── candidate/
│   ├── dashboard/
│   ├── events/
│   ├── evaluation/
│   ├── training/
│   ├── management/
│   └── admin/
│
├── hooks/
├── services/
├── utils/
├── styles/
│   └── tokens/       ← colors, spacing, typography, shadows, radius
└── assets/
```

### 6.3 Princípios da Arquitetura

- **Design System First** — construir o design system antes da lógica complexa
- **Componentização com responsabilidade única** — cada componente faz uma coisa
- Evitar componentes gigantes e lógica pesada no JSX
- Separar UI de lógica; usar composição e hooks customizados
- Evitar duplicação de código

---

## 7. Design System

### 7.1 Identidade Visual

A identidade visual é baseada no layout já existente da etapa **Case**, que servirá como referência para todas as outras etapas (dinâmica, entrevista, dashboards, gestão).

Características:

- Soft-UI corporativo
- Mobile-first
- Cards arredondados com muito espaçamento
- Azul institucional como cor primária
- Feedback visual forte
- Navbar inferior
- Hero sections, badges e floating buttons
- Modais modernos

### 7.2 Cores Principais

| Token | Valor |
|-------|-------|
| `primary` | `#00629B` |
| `background` | `#F8FAFC` |
| `success` | `#16A34A` |
| `danger` | `#DC2626` |

### 7.3 Tipografia

| Uso | Fonte |
|-----|-------|
| Headlines | Outfit |
| Body | Plus Jakarta Sans |

### 7.4 Tokens Visuais

Criar tokens para: `colors`, `typography`, `spacing`, `radius` e `shadows`.

### 7.5 Componentes UI (Atômicos)

Sem regra de negócio, utilizam apenas tokens:

`Button` · `Input` · `Card` · `Modal` · `Badge` · `Typography` · `Checkbox` · `Tabs` · `Avatar`

### 7.6 Componentes Compostos

Combinações dos componentes UI, sem lógica de domínio complexa:

`StatusCard` · `Timeline` · `Stepper` · `BottomNav` · `EventCard` · `MetricsPanel` · `DashboardHeader` · `Calendar`

---

## 8. Dashboards por Perfil

Cada perfil recebe um dashboard diferente, composto por widgets relevantes ao seu contexto:

| Perfil | Conteúdo do Dashboard |
|--------|----------------------|
| **Trainee** | Progresso, agenda, etapas, tarefas, feedbacks |
| **Avaliador** | Avaliações pendentes, entrevistas, grupos |
| **Gestor** | Métricas, analytics, gerenciamento, candidatos |
| **Admin** | Permissões, manutenção, sistema global |

---

## 9. Entidades Principais

| Entidade | Representa |
|----------|-----------|
| `Candidate` | O candidato e seu perfil |
| `Event` | Dinâmica, entrevista ou evento do case |
| `DynamicGroup` | Grupos da dinâmica |
| `InterviewSession` | Entrevista individual |
| `Evaluation` | Notas, feedbacks e critérios |
| `Training` | Treinamentos, tarefas e materiais |

---

## 10. UX — Navegação Contextual

A UX é dividida em dois contextos:

### Fora do PSE (plataforma global)

Navbar inferior com: **Home · Agenda · Demandas · Perfil**

### Dentro do PSE (workspace contextual)

Navbar contextual com: **Jornada · Avaliações · Case · Ranking**

O PSE não substitui a plataforma — ele roda dentro dela como um workspace.

---

## 11. Backend e Integração

O backend atual utiliza **Google Apps Script (GAS)**. O frontend deve usar adapters/services para desacoplar React do GAS:

```
services/googleScriptAdapter.js
```

O backend definitivo e a autenticação completa ainda não são prioridade.

---

## 12. Fluxo de Construção Recomendado

| Etapa | Ação |
|-------|------|
| 1 | Extrair Design System do Case existente |
| 2 | Criar tokens (cores, tipografia, espaçamento, etc.) |
| 3 | Criar componentes UI atômicos |
| 4 | Criar componentes compostos |
| 5 | Criar App Shell (layouts, router, providers) |
| 6 | Implementar RBAC + autenticação |
| 7 | Criar dashboard base |
| 8 | Criar módulo de Inscrição |
| 9 | Criar módulo de Dinâmica |
| 10 | Criar módulo de Entrevista |
| 11 | Integrar módulo de Case |

> **Prioridade atual:** arquitetura, UX, design system, componentização e padronização visual. Backend e permissões reais ficam para fases posteriores.

---

## 13. O que ainda NÃO implementar agora

- Redux / Zustand
- APIs complexas ou backend definitivo
- Autenticação completa
- WebSocket
- Lógica de negócio pesada
- RBAC com tokens de servidor

---

## 14. Crítica à Estrutura de Pastas sob a Ótica do RBAC

A estrutura de pastas planejada é sólida em termos gerais, mas apresenta **pontos de tensão com o padrão RBAC** que merecem atenção:

### ⚠️ Problema 1 — `features/auth/` versus `app/auth/`

O RBAC correto exige que toda a camada de autorização (permissões, roles, guards) resida em `app/auth/`, separada do domínio de produto. No entanto, a estrutura prevê uma pasta `features/auth/`, o que cria ambiguidade: **o que vai em cada uma?**

Se `features/auth/` conter lógica de login/registro e `app/auth/` contiver permissões, a separação é válida. Mas se qualquer lógica de permissão migrar para `features/auth/`, o RBAC começa a se fragmentar — exatamente o anti-padrão que se quer evitar.

**Recomendação:** deixar `features/auth/` exclusivamente para UI de autenticação (páginas de login, formulários) e manter toda a lógica de autorização em `app/auth/`.

---

### ⚠️ Problema 2 — `features/` planas demais para controle por contexto

O RBAC do PSE distingue permissões **por etapa** (inscrição, dinâmica, entrevista, case). Mas a estrutura de features não reflete esse modelo de contexto/workspace descrito na visão geral.

Exemplo: `features/events/dynamic/` não indica se o componente é visualizado por um `TRAINEE` ou gerenciado por um `GESTOR`. Isso pode levar a decisões de acesso espalhadas nas próprias páginas em vez de nos guards.

**Recomendação:** considerar um agrupamento por domínio de permissão dentro das features, ou adotar convenções claras que indiquem quais sub-pastas são para visão de participante e quais são para gestão.

---

### ⚠️ Problema 3 — Ausência de `guards/` explícito

A estrutura prevê `app/auth/` com `Can.jsx` e `ProtectedRoute.jsx`, mas não há uma pasta `guards/` explícita. Com o crescimento do sistema (múltiplos contextos, workspaces e permissões específicas por etapa), um único arquivo `Can.jsx` pode não ser suficiente.

**Recomendação:** criar `app/auth/guards/` contendo guards especializados, como `CanInPSE.jsx`, `CanManageEvent.jsx`, etc., para evitar que o `Can.jsx` genérico acumule lógica de contexto.

---

### ⚠️ Problema 4 — `components/` global ignora contexto de permissão

Componentes em `components/composed/` (como `MetricsPanel`, `DashboardHeader`) são usados em dashboards diferentes para cada perfil. Se esses componentes não receberem props de permissão ou forem construídos com visibilidade variável via `Can`, a lógica de acesso provavelmente vai vazar para as páginas que os montam.

**Recomendação:** estabelecer uma convenção de que componentes compostos que diferem por perfil devem receber dados filtrados externamente, não decidir internamente o que mostrar baseado em role.

---

### ✅ O que está bem

- A separação entre `app/` (infraestrutura) e `features/` (domínio) é correta para RBAC.
- `styles/tokens/` separado garante que o design system não mistura preocupações.
- `hooks/` e `services/` globais permitem encapsular lógica de acesso à API sem duplicação.
- O planejamento de colocar RBAC em `app/auth/` é a decisão arquitetural mais importante e está correta.
