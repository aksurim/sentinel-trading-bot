/**
 * TopBar.tsx
 * Barra superior fixa com: logo, relógio UTC, status de conexão,
 * seletor de conta, e botão de logout
 */

'use client';

import React, { useState, useEffect } from 'react';
import { signOut, useSession } from 'next-auth/react';
import { Menu, LogOut, Clock } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TopBarProps {
  onToggleSidebar: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onToggleSidebar }) => {
  const { data: session } = useSession();
  const [currentTime, setCurrentTime] = useState<string>('');
  const [isConnected, setIsConnected] = useState(true); // TODO: integrar com Socket.io
  const [selectedAccount, setSelectedAccount] = useState('account-1'); // TODO: buscar de store

  // Atualizar relógio UTC a cada segundo
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const utcTime = now.toLocaleTimeString('pt-BR', {
        hour12: false,
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setCurrentTime(utcTime);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="h-16 bg-slate-950/95 backdrop-blur border-b border-slate-700 flex items-center justify-between px-4 sticky top-0 z-40">
      {/* Lado esquerdo: Menu hamburguer (mobile) + Logo */}
      <div className="flex items-center gap-3">
        {/* Menu hamburguer (mobile only) */}
        <button
          onClick={onToggleSidebar}
          className="p-2 hover:bg-slate-800 rounded lg:hidden"
          title="Menu"
        >
          <Menu size={20} className="text-slate-300" />
        </button>

        {/* Logo/Branding */}
        <div className="hidden lg:flex items-center">
          <h1 className="text-lg font-bold bg-gradient-to-r from-green-400 to-green-500 bg-clip-text text-transparent">
            SENTINEL
          </h1>
        </div>
      </div>

      {/* Lado direito: Status + Relógio + Conta + Logout */}
      <div className="flex items-center gap-4">
        {/* Status de conexão */}
        <div className="flex items-center gap-2">
          {isConnected ? (
            <>
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-green-400 hidden sm:inline">Conectado</span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-red-500 rounded-full"></div>
              <span className="text-xs text-red-400 hidden sm:inline">Desconectado</span>
            </>
          )}
        </div>

        {/* Relógio UTC */}
        <div className="flex items-center gap-2 text-slate-300 hidden sm:flex">
          <Clock size={16} className="text-slate-400" />
          <span className="text-sm font-mono">{currentTime || '--:--:--'} UTC</span>
        </div>

        {/* Seletor de Conta */}
        <Select value={selectedAccount} onValueChange={setSelectedAccount}>
          <SelectTrigger className="w-32 h-9 bg-slate-800 border-slate-600 text-slate-200 text-sm">
            <SelectValue placeholder="Conta" />
          </SelectTrigger>
          <SelectContent className="bg-slate-800 border-slate-600">
            <SelectItem value="account-1">Conta 1</SelectItem>
            <SelectItem value="account-2">Conta 2</SelectItem>
            <SelectItem value="account-3">Conta 3</SelectItem>
          </SelectContent>
        </Select>

        {/* Logout */}
        <button
          onClick={() => signOut({ redirect: true, callbackUrl: '/login' })}
          className="p-2 hover:bg-slate-800 rounded transition-colors text-slate-300 hover:text-red-400"
          title="Sair"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
};


