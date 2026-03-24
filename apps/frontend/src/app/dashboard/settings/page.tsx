'use client';

import React from 'react';

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Configurações</h1>
        <p className="text-slate-400 mt-2">Limites de risco, modo operacional e controle do sistema</p>
      </header>

      {/* Placeholder para desenvolvimento da etapa 6.9.4 */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-8 text-center">
        <p className="text-slate-400">⚙️ Página de Configurações — Em desenvolvimento (Etapa 6.9.4)</p>
        <p className="text-sm text-slate-600 mt-2">
          Limites de risco, DRY_RUN toggle com aviso, status do sistema
        </p>
      </div>
    </div>
  );
}

