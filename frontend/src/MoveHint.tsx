import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { Game, MoveSuggestion } from './types';
import './move-hint.css';

export type BoardHint = MoveSuggestion & { gameId: number };

// Each playable board revision mounts a fresh hint control.
export function MoveHint({ game, hint, onChange }: {
  game: Game;
  hint: BoardHint | null;
  onChange: (hint: BoardHint | null) => void;
}) {
  const requestId = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { ++requestId.current; }, []);

  async function showHint() {
    const id = ++requestId.current;
    setError('');
    setLoading(true);
    try {
      const result = await api.hint(game.id);
      if (id !== requestId.current) return;
      if (result.version !== game.version || result.player !== game.nextPlayer || game.board[result.position] !== '') {
        setError('The saved board has changed. Refresh the game for a new hint.');
        return;
      }
      onChange({ ...result, gameId: game.id });
    } catch (failure) {
      if (id === requestId.current) setError(failure instanceof Error ? failure.message : 'The hint is unavailable. Try again.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  return <div className="move-hint">
    <button className="hint-button" disabled={loading} onClick={() => hint ? onChange(null) : void showHint()}>
      {loading ? 'Finding a move…' : hint ? 'Hide hint' : 'Show hint'}
    </button>
    <span id="move-hint-description" role="status">{hint
      ? `Suggested for ${hint.player}: row ${Math.floor(hint.position / 3) + 1}, column ${hint.position % 3 + 1}.`
      : error}</span>
  </div>;
}
