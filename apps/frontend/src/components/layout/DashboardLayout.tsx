'use client';

/**
 * DashboardLayout.tsx
 * Container raiz da dashboard — gerencia sidebar colapsável, topbar fixa e content área
 * 
 * Layout responsivo:
 * - Desktop (1024px+): sidebar expandido à esquerda, content à direita
 * - Tablet (768px-1024px): sidebar colapsado (ícones apenas), content integral
 * - Mobile (<768px): sidebar hidden, menu hamburguer no topbar
 */

import React, { ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { StatusBar } from './StatusBar';

interface DashboardLayoutProps {
  children: ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = React.useState(true);

  return (
    <div className="flex h-screen w-full bg-slate-950 dark">
      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <TopBar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />

        {/* Status Bar (4 métricas ao vivo) */}
        <StatusBar />

        {/* Content Area (scrollável) */}
        <main className="flex-1 overflow-auto">
          <div className="p-4">{children}</div>
        </main>
      </div>

      {/* Toaster (para notificações) — integrado globalmente */}
    </div>
  );
};

