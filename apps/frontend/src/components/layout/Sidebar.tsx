/**
 * Sidebar.tsx
 * Navegação lateral colapsável com 5 rotas principais
 * - Expandido: mostra ícones + labels
 * - Colapsado: apenas ícones (w-20)
 * - Mobile: hidden por padrão
 */

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Wallet,
  TrendingUp,
  ReceiptText,
  Zap,
  Settings,
  SettingsIcon,
  ChevronLeft,
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const menuItems = [
  { name: 'Overview', href: '/dashboard', icon: Home, label: 'Overview' },
  { name: 'Contas', href: '/dashboard/accounts', icon: Wallet, label: 'Contas' },
  { name: 'Posições', href: '/dashboard/positions', icon: TrendingUp, label: 'Posições' },
  { name: 'Trade', href: '/dashboard/trade', icon: ReceiptText, label: 'Trade' },
  { name: 'Sinais', href: '/dashboard/signals', icon: Zap, label: 'Sinais' },
  { name: 'Estratégias', href: '/dashboard/strategies', icon: Settings, label: 'Estratégias' },
  { name: 'Configurações', href: '/dashboard/settings', icon: SettingsIcon, label: 'Configurações' },
];

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, setIsOpen }) => {
  const pathname = usePathname();

  return (
    <>
      {/* Sidebar (desktop: sempre visível; mobile: hidden por padrão) */}
      <aside
        className={`
          flex-shrink-0 flex flex-col bg-slate-900 border-r border-slate-700
          transition-all duration-300 ease-in-out
          hidden lg:flex
          ${isOpen ? 'w-64' : 'w-20'}
        `}
      >
        {/* Logo e Toggle Button */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-700">
          {isOpen && (
            <h1 className="text-lg font-bold bg-gradient-to-r from-green-400 to-green-500 bg-clip-text text-transparent">
              SENTINEL
            </h1>
          )}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-1 hover:bg-slate-800 rounded transition-colors hidden lg:block"
            title={isOpen ? 'Colapsar' : 'Expandir'}
          >
            <ChevronLeft
              size={20}
              className={`text-slate-400 transition-transform ${!isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Menu Items */}
        <nav className="flex-1 px-3 py-4 space-y-2 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`
                  flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium
                  transition-all duration-200
                  ${
                    isActive
                      ? 'bg-slate-800 text-green-400 border-l-2 border-green-400'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                  }
                `}
                title={isOpen ? '' : item.label}
              >
                <Icon size={18} className="flex-shrink-0" />
                {isOpen && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Footer (se isOpen) */}
        {isOpen && (
          <div className="border-t border-slate-700 p-3 text-xs text-slate-500 text-center">
            v1.0.0
          </div>
        )}
      </aside>

      {/* Mobile Menu Overlay (implementado em TopBar) */}
    </>
  );
};



