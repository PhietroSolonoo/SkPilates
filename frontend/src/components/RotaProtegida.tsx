import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, type PapelUsuario } from '../contexts/AuthContext';

interface Props {
  papeis: PapelUsuario[];
  children: ReactNode;
  redirecionarPara?: string;
}

export default function RotaProtegida({
  papeis,
  children,
  redirecionarPara = '/login',
}: Props) {
  const { usuario, carregando } = useAuth();

  if (carregando) {
    return (
      <main className="auth-container">
        <div className="auth-card">
          <p className="auth-subtitulo">Carregando…</p>
        </div>
      </main>
    );
  }

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (!papeis.includes(usuario.papel)) {
    return <Navigate to={redirecionarPara} replace />;
  }

  return <>{children}</>;
}