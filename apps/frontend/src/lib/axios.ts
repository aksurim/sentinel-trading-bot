/**
 * lib/axios.ts
 *
 * Instância de axios configurada para o frontend
 */

import axiosLib, { AxiosInstance } from 'axios';
import { getSession } from 'next-auth/react';

const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

const instance: AxiosInstance = axiosLib.create({
  baseURL: API_URL,
  timeout: 10000,
});

// Interceptor para adicionar token JWT nos headers
instance.interceptors.request.use(async (config) => {
  const session = await getSession();
  if (session && 'backendToken' in session && typeof session.backendToken === 'string') {
    config.headers.Authorization = `Bearer ${session.backendToken}`;
  }
  return config;
});

// Interceptor para erros
instance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expirado, redirecionar para login
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

export const axios = instance;


