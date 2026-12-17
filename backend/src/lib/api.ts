import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

function lerCookie(nome: string): string | null {
  const match = document.cookie.match(
    new RegExp('(?:^|; )' + nome.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)')
  );
  return match ? decodeURIComponent(match[1]) : null;
}

const METODOS_MUTANTES = ['post', 'put', 'patch', 'delete'];

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const metodo = (config.method ?? 'get').toLowerCase();
  if (METODOS_MUTANTES.includes(metodo)) {
    const csrf = lerCookie('sk_csrf');
    if (csrf) {
      config.headers.set('X-CSRF-Token', csrf);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:nao-autenticado'));
    }
    return Promise.reject(error);
  }
);

export function obterMensagemErro(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const dados = error.response?.data as
      | { mensagem?: string; erro?: string; detalhes?: unknown }
      | undefined;
    if (dados?.mensagem) return dados.mensagem;
    if (dados?.erro) return dados.erro;
    if (error.code === 'ERR_NETWORK') {
      return 'Nao foi possivel conectar ao servidor.';
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Erro inesperado.';
}