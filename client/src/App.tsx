import { AuthProvider, useAuth } from './context/AuthContext';
import { GameProvider, useGame } from './context/GameContext';
import { AuthPage } from './pages/AuthPage';
import { BattlePage } from './pages/BattlePage';
import { DraftPage } from './pages/DraftPage';
import { LobbyPage } from './pages/LobbyPage';

function ScreenRouter() {
  const { user, loading } = useAuth();
  const { draft, battle } = useGame();

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-neutral-400 text-sm">
        Loading...
      </div>
    );
  }

  if (!user) return <AuthPage />;
  if (battle) return <BattlePage />;
  if (draft) return <DraftPage />;
  return <LobbyPage />;
}

export function App() {
  return (
    <AuthProvider>
      <GameProvider>
        <ScreenRouter />
      </GameProvider>
    </AuthProvider>
  );
}