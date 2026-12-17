import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';

export type PapelUsuario = 'administrador' | 'instrutor' | 'aluno';

export interface UsuarioAutenticado {
  id: string;
  email: string;
  papel: PapelUsuario;
}

export interface ResultadoLogin {
  requerMfa: boolean;
  desafioMfa?: string;
  usuario?: UsuarioAutenticado;
}

interface AuthContextValue {
  usuario: UsuarioAutenticado | null;
  carregando: boolean;
  login: (email: string, senha: string) => Promise<ResultadoLogin>;
  validarMfa: (desafioMfa: string, codigo: string) => Promise<UsuarioAutenticado>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarSessao = useCallback(async () => {
    try {
      const { data } = await api.get<{ usuario: UsuarioAutenticado }>('/auth/me');
      setUsuario(data.usuario);
    } catch {
      setUsuario(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregarSessao();
  }, [carregarSessao]);

  useEffect(() => {
    const aoNaoAutenticado = () => setUsuario(null);
    window.addEventListener('auth:nao-autenticado', aoNaoAutenticado);
    return () => {
      window.removeEventListener('auth:nao-autenticado', aoNaoAutenticado);
    };
  }, []);

  const login = useCallback(
    async (email: string, senha: string): Promise<ResultadoLogin> => {
      const { data } = await api.post<ResultadoLogin>('/auth/login', {
        email,
        senha,
      });

      if (!data.requerMfa && data.usuario) {
        setUsuario(data.usuario);
      }
      return data;
    },
    []
  );

  const validarMfa = useCallback(
    async (desafioMfa: string, codigo: string): Promise<UsuarioAutenticado> => {
      const { data } = await api.post<{ usuario: UsuarioAutenticado }>(
        '/auth/mfa',
        { desafioMfa, codigo }
      );
      setUsuario(data.usuario);
      return data.usuario;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Mesmo que o logout falhe no servidor (sessao ja expirada, por exemplo),
      // limpamos o estado local.
    } finally {
      setUsuario(null);
    }
  }, []);

  const valor = useMemo<AuthContextValue>(
    () => ({ usuario, carregando, login, validarMfa, logout }),
    [usuario, carregando, login, validarMfa, logout]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
}