import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import type { Game } from './types';

const round: Game = {
  id: 7, mode: 'LOCAL', status: 'ACTIVE', winner: null, nextPlayer: 'X', version: 0,
  board: Array(9).fill(''), moves: [], winningLine: [],
  createdAt: '2026-12-01T12:00:00Z', updatedAt: '2026-12-01T12:00:00Z'
};
const reply = (data: unknown) => Response.json(data);

function openGame(hint: () => Promise<Response>) {
  let game = round;
  const fetcher = vi.fn(async (url: string, options: RequestInit) => {
    switch (url) {
      case '/api/session':
        return reply({ authenticated: true, csrfToken: 'test', user: { username: 'player', displayName: 'Player' } });
      case '/api/stats':
        return reply({ activeGames: 1, totalGames: 1, completedGames: 0, xWins: 0, oWins: 0, draws: 0 });
      case '/api/games': return reply([game]);
      case '/api/games/7/hint': return hint();
      case '/api/games/7/moves': {
        const { position } = JSON.parse(String(options.body));
        const board = [...game.board];
        board[position] = 'X';
        game = { ...game, board, version: 1, nextPlayer: 'O', moves: [{ position, player: 'X', moveNumber: 1 }] };
        return reply(game);
      }
      default: throw new Error('Unexpected request ' + url);
    }
  });
  vi.stubGlobal('fetch', fetcher);
  render(<App />);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());

test('a hint identifies an empty square on demand and leaves the choice of move to the player', async () => {
  const user = userEvent.setup();
  const fetcher = openGame(async () => reply({ player: 'X', position: 4, version: 0 }));
  await user.click(await screen.findByRole('button', { name: 'Show hint' }));
  const square = screen.getByRole('gridcell', { name: 'Row 2, column 2, empty' });
  expect(square).toHaveAccessibleDescription('Suggested for X: row 2, column 2.');
  expect(fetcher.mock.calls.every(([, options]) => options.method === 'GET')).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Hide hint' }));
  expect(square).not.toHaveAttribute('aria-describedby');
  await user.click(screen.getByRole('button', { name: 'Show hint' }));
  await user.click(screen.getByRole('gridcell', { name: 'Row 1, column 1, empty' }));
  await screen.findByRole('heading', { name: 'O to move.' });
  expect(square).not.toHaveAttribute('aria-describedby');
  expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/moves'))).toHaveLength(1);
});

test('a result for a newer revision asks the player to refresh', async () => {
  const user = userEvent.setup();
  openGame(async () => reply({ player: 'X', position: 4, version: 2 }));
  await user.click(await screen.findByRole('button', { name: 'Show hint' }));
  await screen.findByText(/saved board has changed/i);
  expect(screen.queryByRole('button', { name: 'Hide hint' })).toBeNull();
});

test('a slow hint cannot appear on the next turn', async () => {
  const user = userEvent.setup();
  let resolve!: (value: Response) => void;
  const pending = new Promise<Response>(done => { resolve = done; });
  openGame(() => pending);
  await user.click(await screen.findByRole('button', { name: 'Show hint' }));
  await user.click(screen.getByRole('gridcell', { name: 'Row 1, column 1, empty' }));
  await screen.findByRole('heading', { name: 'O to move.' });
  await act(async () => { resolve(reply({ player: 'X', position: 4, version: 0 })); });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Show hint' })).toBeEnabled());
  expect(screen.queryByText(/Suggested for X/)).toBeNull();
});
