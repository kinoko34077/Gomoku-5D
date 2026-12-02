import type { Board, CellState, Coordinate, GameSettings, Player, WinInfo } from './types';

export function createEmptyBoard(size: number): Board {
  const board: Board = [];
  for (let x = 0; x < size; x++) {
    const plane: CellState[][] = [];
    for (let y = 0; y < size; y++) {
      const row: CellState[] = [];
      for (let z = 0; z < size; z++) {
        row.push({
          phase: 0,
          lastPlayer: null,
          streak: {
            white: 0,
            black: 0,
          },
        });
      }
      plane.push(row);
    }
    board.push(plane);
  }
  return board;
}

export function makeMove(
  board: Board,
  x: number,
  y: number,
  z: number,
  player: Player,
  maxPhases = 10,
): Board {
  const newBoard: Board = board.map(plane =>
    plane.map(row =>
      row.map(cell => ({
        phase: cell.phase,
        lastPlayer: cell.lastPlayer,
        streak: { ...cell.streak },
      })),
    ),
  );

  applyMoveToCell(newBoard[x][y][z], player, maxPhases);
  return newBoard;
}

function applyMoveToCell(cell: CellState, player: Player, maxPhases: number): void {
  const previousPlayer = cell.lastPlayer;
  const isFirstPlacement = previousPlayer === null && cell.streak.white === 0 && cell.streak.black === 0;

  cell.phase = isFirstPlacement ? 0 : (cell.phase + 1) % maxPhases;
  cell.lastPlayer = player;

  if (previousPlayer === player) {
    cell.streak[player] += 1;
  } else {
    const opponent: Player = player === 'white' ? 'black' : 'white';
    cell.streak[opponent] = 0;
    cell.streak[player] = 1;
  }

}

// Share untouched cells only inside this synchronous, read-only win check.
export function checkSimulatedMoveWin(
  board: Board,
  x: number,
  y: number,
  z: number,
  player: Player,
  settings: GameSettings,
): WinInfo | null {
  const simulatedBoard = board.slice();
  simulatedBoard[x] = board[x].slice();
  simulatedBoard[x][y] = board[x][y].slice();
  const cell = board[x][y][z];
  const simulatedCell: CellState = {
    phase: cell.phase,
    lastPlayer: cell.lastPlayer,
    streak: { ...cell.streak },
  };
  applyMoveToCell(simulatedCell, player, settings.maxPhases);
  simulatedBoard[x][y][z] = simulatedCell;
  return checkWin(simulatedBoard, settings, player);
}

export const DIRECTIONS: Coordinate[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 1, 0],
  [1, -1, 0],
  [1, 0, 1],
  [1, 0, -1],
  [0, 1, 1],
  [0, 1, -1],
  [1, 1, 1],
  [1, 1, -1],
  [1, -1, 1],
  [1, -1, -1],
];

export function isOutOfBounds(x: number, y: number, z: number, size: number): boolean {
  return x < 0 || x >= size || y < 0 || y >= size || z < 0 || z >= size;
}

function isSequentialPhaseLine(phases: number[], maxPhases: number): boolean {
  let isIncreasing = true;
  let isDecreasing = true;

  for (let i = 0; i < phases.length - 1; i++) {
    const diff = (phases[i + 1] - phases[i] + maxPhases) % maxPhases;
    if (diff !== 1) isIncreasing = false;
    if (diff !== maxPhases - 1) isDecreasing = false;
  }

  return isIncreasing || isDecreasing;
}

export function evaluateLineWin(
  cells: CellState[],
  lineCoords: Coordinate[],
  settings: GameSettings,
  activePlayer: Player,
): WinInfo[] {
  if (cells.length === 0 || !cells.every(cell => cell.lastPlayer !== null)) return [];

  const firstPlayer = cells[0].lastPlayer;
  const sameOwner = firstPlayer !== null && cells.every(cell => cell.lastPlayer === firstPlayer);
  const phases = cells.map(cell => cell.phase);
  const firstPhase = phases[0];
  const samePhase = phases.every(phase => phase === firstPhase);
  const sequentialPhase = isSequentialPhaseLine(phases, settings.maxPhases);
  const wins: WinInfo[] = [];

  if (settings.lineWinModel === 'B') {
    if (!sameOwner || firstPlayer === null) return [];

    if (samePhase) {
      wins.push({
        type: 'phase_same',
        winner: firstPlayer,
        cells: lineCoords,
        description: `${firstPlayer === 'white' ? '白' : '黒'}が位相 ${firstPhase} で ${settings.winLength} 連を作りました。`,
      });
    }
    if (sequentialPhase) {
      wins.push({
        type: 'phase_seq',
        winner: firstPlayer,
        cells: lineCoords,
        description: `${firstPlayer === 'white' ? '白' : '黒'}が位相 ${phases.join(' → ')} の階段連を作りました。`,
      });
    }
    return wins;
  }

  if (samePhase) {
    wins.push({
      type: 'phase_same',
      winner: activePlayer,
      cells: lineCoords,
      description: `${activePlayer === 'white' ? '白' : '黒'}が共有位相 ${firstPhase} の ${settings.winLength} 連を完成しました。`,
    });
  }
  if (sequentialPhase) {
    wins.push({
      type: 'phase_seq',
      winner: activePlayer,
      cells: lineCoords,
      description: `${activePlayer === 'white' ? '白' : '黒'}が共有位相 ${phases.join(' → ')} の階段連を完成しました。`,
    });
  }
  if (sameOwner) {
    wins.push({
      type: 'xyz',
      winner: activePlayer,
      cells: lineCoords,
      description: `${activePlayer === 'white' ? '白' : '黒'}が XYZ ${settings.winLength} 連を完成しました。`,
    });
  }

  return wins;
}

export function checkWin(
  board: Board,
  settings: GameSettings,
  activePlayer: Player,
): WinInfo | null {
  const size = board.length;
  const lineLength = settings.winLength;
  const streakLength = settings.streakWinLength;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const cell = board[x][y][z];
        if (cell.streak.white >= streakLength) {
          return {
            type: 'streak',
            winner: 'white',
            cells: [[x, y, z]],
            description: `白が (${x}, ${y}, ${z}) で同位置コンボ ${streakLength} 連を達成しました。`,
          };
        }
        if (cell.streak.black >= streakLength) {
          return {
            type: 'streak',
            winner: 'black',
            cells: [[x, y, z]],
            description: `黒が (${x}, ${y}, ${z}) で同位置コンボ ${streakLength} 連を達成しました。`,
          };
        }
      }
    }
  }

  const lineWins: WinInfo[] = [];

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        for (const [dx, dy, dz] of DIRECTIONS) {
          const endX = x + (lineLength - 1) * dx;
          const endY = y + (lineLength - 1) * dy;
          const endZ = z + (lineLength - 1) * dz;
          if (isOutOfBounds(endX, endY, endZ, size)) continue;
          const lineCoords: Coordinate[] = [];
          const cells: CellState[] = [];

          for (let i = 0; i < lineLength; i++) {
            const cx = x + i * dx;
            const cy = y + i * dy;
            const cz = z + i * dz;
            lineCoords.push([cx, cy, cz]);
            cells.push(board[cx][cy][cz]);
          }

          lineWins.push(...evaluateLineWin(cells, lineCoords, settings, activePlayer));
        }
      }
    }
  }

  if (lineWins.length > 0) {
    if (settings.lineWinModel === 'A') {
      return lineWins.find(win => win.type === 'phase_same' || win.type === 'phase_seq') ?? lineWins[0];
    }
    const ownWin = lineWins.find(win => win.winner === activePlayer);
    return ownWin || lineWins[0];
  }

  return null;
}

export interface Threat {
  type: 'xyz_4' | 'phase_4' | 'streak_pressure';
  player?: Player;
  cells: Coordinate[];
  description: string;
}

function getNextPhaseForThreatCell(cell: CellState, maxPhases: number): number {
  const isFirstPlacement = cell.lastPlayer === null && cell.streak.white === 0 && cell.streak.black === 0;
  return isFirstPlacement ? 0 : (cell.phase + 1) % maxPhases;
}

export function detectThreats(board: Board, settings: GameSettings): Threat[] {
  const size = board.length;
  const lineLength = settings.winLength;
  const maxPhases = settings.maxPhases;
  const threats: Threat[] = [];
  const seenThreats = new Set<string>();

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const cell = board[x][y][z];
        if (cell.streak.white >= 3) {
          threats.push({
            type: 'streak_pressure',
            player: 'white',
            cells: [[x, y, z]],
            description: `白が (${x}, ${y}, ${z}) で同位置コンボ ${cell.streak.white} 連です。`,
          });
        }
        if (cell.streak.black >= 3) {
          threats.push({
            type: 'streak_pressure',
            player: 'black',
            cells: [[x, y, z]],
            description: `黒が (${x}, ${y}, ${z}) で同位置コンボ ${cell.streak.black} 連です。`,
          });
        }
      }
    }
  }

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        for (const [dx, dy, dz] of DIRECTIONS) {
          const endX = x + (lineLength - 1) * dx;
          const endY = y + (lineLength - 1) * dy;
          const endZ = z + (lineLength - 1) * dz;
          if (isOutOfBounds(endX, endY, endZ, size)) continue;

          const lineCoords: Coordinate[] = [];
          const cells: CellState[] = [];
          for (let i = 0; i < lineLength; i++) {
            const coord: Coordinate = [x + i * dx, y + i * dy, z + i * dz];
            lineCoords.push(coord);
            cells.push(board[coord[0]][coord[1]][coord[2]]);
          }

          for (const player of ['white', 'black'] as const) {
            const ownedCount = cells.filter(cell => cell.lastPlayer === player).length;
            if (ownedCount !== lineLength - 1) continue;

            const missingIndex = cells.findIndex(cell => cell.lastPlayer !== player);
            if (missingIndex === -1) continue;

            const phases = cells.map((cell, index) =>
              index === missingIndex ? getNextPhaseForThreatCell(cell, maxPhases) : cell.phase,
            );

            const allSamePhase = phases.every(phase => phase === phases[0]);
            const sequentialPhase = isSequentialPhaseLine(phases, maxPhases);
            if (!allSamePhase && !sequentialPhase) continue;

            const threatType = allSamePhase ? 'phase_4' : 'xyz_4';
            const key = `${threatType}:${player}:${lineCoords.map(coord => coord.join(',')).join('|')}`;
            if (seenThreats.has(key)) continue;

            seenThreats.add(key);
            threats.push({
              type: threatType,
              player,
              cells: lineCoords,
              description: allSamePhase
                ? `${player === 'white' ? '白' : '黒'}が同位相の 4 連を作っています。`
                : `${player === 'white' ? '白' : '黒'}が位相階段の 4 連を作っています。`,
            });
          }
        }
      }
    }
  }

  return threats;
}
