import { Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import Login from './pages/Login';
import RecuperarSenha from './pages/RecuperarSenha';
import CadastroAluno from './pages/CadastroAluno';
import PoliticaPrivacidade from './pages/PoliticaPrivacidade';
import HistoricoAcessos from './pages/HistoricoAcessos';
import AreaAluno from './pages/AreaAluno';
import RotaProtegida from './components/RotaProtegida';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/recuperar-senha" element={<RecuperarSenha />} />
      <Route path="/cadastro-aluno" element={<CadastroAluno />} />
      <Route path="/privacidade" element={<PoliticaPrivacidade />} />

      <Route
        path="/historico-acessos"
        element={
          <RotaProtegida papeis={['administrador', 'instrutor', 'aluno']}>
            <HistoricoAcessos />
          </RotaProtegida>
        }
      />

      <Route
        path="/area-aluno"
        element={
          <RotaProtegida papeis={['aluno']}>
            <AreaAluno />
          </RotaProtegida>
        }
      />
    </Routes>
  );
}

export default App;