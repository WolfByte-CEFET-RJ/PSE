// ============================================================
// DemandsPage.jsx
// Tela de Demandas da Equipe com cards e checkboxes interativos.
//
// Como funciona a lógica para iniciantes:
//   1. Criamos um estado (useState) com a lista de demandas.
//      Cada demanda tem um 'id', um 'titulo' e um 'concluido' (true/false).
//   2. Quando o usuário clica no checkbox de um card, a função 'toggleDemanda'
//      inverte o estado daquela demanda específica (de false para true ou vice-versa).
//   3. O React redesenha a tela automaticamente mostrando o check azul marcado!
// ============================================================

import { useState } from 'react'
import { DashboardHeader } from '../../../../components/composed/DashboardHeader/DashboardHeader'
import { Card } from '../../../../components/ui/Card/Card'
import { Checkbox } from '../../../../components/ui/Checkbox/Checkbox'
import { BottomNavigation } from '../../../../components/ui/BottomNavigation/BottomNavigation'
import { navigationItems } from '../../home/mocks/home.data'

export function DemandsPage() {
  // Lista inicial de demandas da equipe (baseada no layout enviado)
  const [demandas, setDemandas] = useState([
    { id: 1, titulo: 'Análise de dados com Pandas', concluido: false },
    { id: 2, titulo: 'Apresentação Canva', concluido: true },
    { id: 3, titulo: 'Apresentação Pessoal', concluido: true },
    { id: 4, titulo: 'Arte e Som', concluido: false },
    { id: 5, titulo: 'Conexões e cordas em recuperação', concluido: false },
    { id: 6, titulo: 'Didática e Impacto Social', concluido: false },
    { id: 7, titulo: 'Elaboração de Relatório de Projeto', concluido: false },
    { id: 8, titulo: 'Eletrônica Teórica', concluido: false },
    { id: 9, titulo: 'Energias Renováveis', concluido: false },
    { id: 10, titulo: 'Equipe e grupo de Afinidade – WIE', concluido: true },
    { id: 11, titulo: 'Eventos', concluido: false },
  ])

  // Função para alternar entre marcado (concluído) e desmarcado
  function toggleDemanda(id) {
    setDemandas((listaAnterior) =>
      listaAnterior.map((item) =>
        item.id === id ? { ...item, concluido: !item.concluido } : item
      )
    )
  }

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8">
        {/* Cabeçalho superior */}
        <DashboardHeader title="Demandas" initials="RF" />

        {/* Título da seção */}
        <h2 className="text-xl font-bold text-text-primary mt-2">
          Demandas da Equipe
        </h2>

        {/* Lista de Cards com Checkboxes */}
        <div className="flex flex-col gap-3">
          {demandas.map((demanda) => (
            <Card
              key={demanda.id}
              className={`flex items-center justify-between p-4 transition-all duration-200 cursor-pointer ${
                demanda.concluido
                  ? 'border-primary/40 bg-blue-50/30'
                  : 'bg-surface hover:border-border-hover'
              }`}
              onClick={() => toggleDemanda(demanda.id)}
            >
              {/* Título da Demanda */}
              <span className={`text-sm font-semibold ${
                demanda.concluido ? 'text-text-primary' : 'text-text-primary'
              }`}>
                {demanda.titulo}
              </span>

              {/* Checkbox interativo */}
              <div onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={demanda.concluido}
                  onChange={() => toggleDemanda(demanda.id)}
                />
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Navegação Inferior */}
      <BottomNavigation items={navigationItems} />
    </main>
  )
}

