'use client';

import { io, Socket } from 'socket.io-client';

interface SocketConnectionParams {
  backendUrl: string;
  token: string;
  accountId: string;
}

let socketInstance: Socket | null = null;
let socketKey: string | null = null;

function buildSocketUrl(backendUrl: string): string {
  return backendUrl.replace(/\/$/, '');
}

export function getDashboardSocket(params: SocketConnectionParams): Socket {
  const normalizedBackendUrl = buildSocketUrl(params.backendUrl);
  const nextKey = `${normalizedBackendUrl}|${params.accountId}|${params.token}`;

  if (socketInstance && socketKey === nextKey) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketKey = null;
  }

  socketInstance = io(`${normalizedBackendUrl}/dashboard`, {
    transports: ['websocket'],
    autoConnect: false,
    auth: {
      token: `Bearer ${params.token}`,
      accountId: params.accountId,
    },
  });

  socketKey = nextKey;
  return socketInstance;
}

export function disconnectDashboardSocket(): void {
  if (!socketInstance) {
    return;
  }

  socketInstance.disconnect();
  socketInstance = null;
  socketKey = null;
}

export function getCurrentDashboardSocket(): Socket | null {
  return socketInstance;
}

