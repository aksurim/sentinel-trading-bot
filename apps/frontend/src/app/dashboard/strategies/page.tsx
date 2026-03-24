'use client';

import React from 'react';

export default function StrategiesPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Estratégias</h1>
        <p className="text-slate-400 mt-2">Controle e configuração de estratégias de trading por conta</p>
      </header>

      {/* Placeholder para desenvolvimento da etapa 6.9.3 */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-8 text-center">
        <p className="text-slate-400">⚙️ Página de Estratégias — Em desenvolvimento (Etapa 6.9.3)</p>
        <p className="text-sm text-slate-600 mt-2">Toggles e edição de parâmetros (MIN_CONFIDENCE, MAX_POSITION_USDC, etc)</p>
      </div>
    </div>
  );
}

