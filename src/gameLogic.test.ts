import { describe, it, expect } from 'vitest';
import { createEmptyBoard, makeMove, checkWin, evaluateLineWin, checkSimulatedMoveWin, createSimulatedMoveWinPredicate, detectThreats } from './gameLogic';
import { DEFAULT_GAME_SETTINGS, type Board, type GameSettings, type Player } from './types';

const TEST_SETTINGS: GameSettings = {
  ...DEFAULT_GAME_SETTINGS,
};

function settingsFor(lineWinModel: 'A' | 'B'): GameSettings {
  return {
    ...TEST_SETTINGS,
    lineWinModel,
  } as GameSettings;
}

function setCellState(
  board: Board,
  x: number,
  y: number,
  z: number,
  targetPhase: number,
  targetPlayer: Player,
): Board {
  let currentBoard = board;
  const currentCell = currentBoard[x][y][z];
  const movesNeeded = currentCell.lastPlayer === null
    ? targetPhase + 1
    : ((targetPhase - currentCell.phase + TEST_SETTINGS.maxPhases) % TEST_SETTINGS.maxPhases) || TEST_SETTINGS.maxPhases;
  const opponent: Player = targetPlayer === 'white' ? 'black' : 'white';
  const sequence: Player[] = [];

  for (let i = 0; i < movesNeeded; i++) {
    if ((movesNeeded - 1 - i) % 2 === 0) {
      sequence.push(targetPlayer);
    } else {
      sequence.push(opponent);
    }
  }

  for (const player of sequence) {
    currentBoard = makeMove(currentBoard, x, y, z, player, TEST_SETTINGS.maxPhases);
  }

  return currentBoard;
}

describe('Phase Gomoku 5D Engine Tests', () => {
  const settings: GameSettings = {
    ...TEST_SETTINGS,
  };

  it('should initialize board correctly', () => {
    const board = createEmptyBoard(settings.boardSize);
    expect(board.length).toBe(6);
    expect(board[0].length).toBe(6);
    expect(board[0][0].length).toBe(6);

    const cell = board[2][3][4];
    expect(cell.phase).toBe(0);
    expect(cell.lastPlayer).toBeNull();
    expect(cell.streak.white).toBe(0);
    expect(cell.streak.black).toBe(0);
  });

  it('should update cell state and streak on move', () => {
    let board = createEmptyBoard(settings.boardSize);

    board = makeMove(board, 1, 1, 1, 'white', settings.maxPhases);
    expect(board[1][1][1].phase).toBe(0);
    expect(board[1][1][1].lastPlayer).toBe('white');
    expect(board[1][1][1].streak.white).toBe(1);
    expect(board[1][1][1].streak.black).toBe(0);

    board = makeMove(board, 1, 1, 1, 'white', settings.maxPhases);
    expect(board[1][1][1].phase).toBe(1);
    expect(board[1][1][1].lastPlayer).toBe('white');
    expect(board[1][1][1].streak.white).toBe(2);
    expect(board[1][1][1].streak.black).toBe(0);

    board = makeMove(board, 1, 1, 1, 'black', settings.maxPhases);
    expect(board[1][1][1].phase).toBe(2);
    expect(board[1][1][1].lastPlayer).toBe('black');
    expect(board[1][1][1].streak.white).toBe(0);
    expect(board[1][1][1].streak.black).toBe(1);
  });

  it('should start the first occupied phase at 0 and wrap through 0..9', () => {
    let board = createEmptyBoard(settings.boardSize);
    const observedPhases: number[] = [];

    for (let i = 0; i < settings.maxPhases + 1; i++) {
      board = makeMove(board, 1, 1, 1, 'white', settings.maxPhases);
      observedPhases.push(board[1][1][1].phase);
    }

    expect(observedPhases).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  });

  it('should detect Streak Win (V-axis)', () => {
    let board = createEmptyBoard(settings.boardSize);

    board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
    expect(checkWin(board, settings, 'white')).toBeNull();

    board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
    board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
    board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
    expect(checkWin(board, settings, 'white')).toBeNull();

    board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
    const win = checkWin(board, settings, 'white');

    expect(win).not.toBeNull();
    expect(win?.type).toBe('streak');
    expect(win?.winner).toBe('white');
    expect(win?.cells).toEqual([[2, 2, 2]]);
  });

  it('Model B should not treat plain XYZ ownership as a win', () => {
    let board = createEmptyBoard(settings.boardSize);

    board = setCellState(board, 0, 0, 0, 1, 'white');
    board = setCellState(board, 1, 0, 0, 3, 'white');
    board = setCellState(board, 2, 0, 0, 6, 'white');
    board = setCellState(board, 3, 0, 0, 2, 'white');
    board = setCellState(board, 4, 0, 0, 8, 'white');

    expect(checkWin(board, settingsFor('B'), 'white')).toBeNull();
  });

  it('Model A should treat plain same-owner XYZ ownership as a win', () => {
    let board = createEmptyBoard(settings.boardSize);

    board = setCellState(board, 0, 0, 0, 1, 'white');
    board = setCellState(board, 1, 0, 0, 3, 'white');
    board = setCellState(board, 2, 0, 0, 6, 'white');
    board = setCellState(board, 3, 0, 0, 2, 'white');
    board = setCellState(board, 4, 0, 0, 8, 'white');

    const win = checkWin(board, settingsFor('A'), 'white');
    expect(win).not.toBeNull();
    expect(win?.type).toBe('xyz');
    expect(win?.winner).toBe('white');
  });

  it('should detect XYZ + Same Phase Win in Model B', () => {
    let board = createEmptyBoard(settings.boardSize);

    for (let x = 0; x < 5; x++) {
      board = setCellState(board, x, 1, 1, 4, 'white');
    }

    const win = checkWin(board, settingsFor('B'), 'white');
    expect(win).not.toBeNull();
    expect(win?.type).toBe('phase_same');
    expect(win?.winner).toBe('white');
    expect(win?.cells.length).toBe(5);
  });

  it('should detect XYZ + Sequential Phase Win in Model B', () => {
    let board = createEmptyBoard(settings.boardSize);

    board = setCellState(board, 1, 0, 1, 8, 'black');
    board = setCellState(board, 1, 1, 1, 9, 'black');
    board = setCellState(board, 1, 2, 1, 0, 'black');
    board = setCellState(board, 1, 3, 1, 1, 'black');
    board = setCellState(board, 1, 4, 1, 2, 'black');

    const win = checkWin(board, settingsFor('B'), 'black');
    expect(win).not.toBeNull();
    expect(win?.type).toBe('phase_seq');
    expect(win?.winner).toBe('black');
  });

  it('Model A should award a mixed-owner same-phase completion to the active player', () => {
    let board = createEmptyBoard(settings.boardSize);
    const owners: Player[] = ['white', 'black', 'white', 'black', 'white'];

    for (let x = 0; x < 5; x++) {
      board = setCellState(board, x, 3, 1, 4, owners[x]);
    }

    const win = checkWin(board, settingsFor('A'), 'black');
    expect(win).not.toBeNull();
    expect(win?.type).toBe('phase_same');
    expect(win?.winner).toBe('black');
  });

  it('Model A should award a mixed-owner cyclic phase sequence to the active player', () => {
    let board = createEmptyBoard(settings.boardSize);
    const phases = [8, 9, 0, 1, 2];
    const owners: Player[] = ['black', 'white', 'black', 'white', 'black'];

    for (let y = 0; y < 5; y++) {
      board = setCellState(board, 1, y, 3, phases[y], owners[y]);
    }

    const win = checkWin(board, settingsFor('A'), 'white');
    expect(win).not.toBeNull();
    expect(win?.type).toBe('phase_seq');
    expect(win?.winner).toBe('white');
  });

  it('Model B should reject a mixed-owner phase line', () => {
    let board = createEmptyBoard(settings.boardSize);
    const owners: Player[] = ['white', 'black', 'white', 'black', 'white'];

    for (let x = 0; x < 5; x++) {
      board = setCellState(board, x, 3, 1, 4, owners[x]);
    }

    expect(checkWin(board, settingsFor('B'), 'black')).toBeNull();
  });

  it('Model A should prioritize a phase line over an earlier-scanned XYZ line', () => {
    const modelA = settingsFor('A');
    let board = createEmptyBoard(modelA.boardSize);
    let turn: Player = 'white';
    const place = (x: number, y: number, z: number) => {
      board = makeMove(board, x, y, z, turn, modelA.maxPhases);
      const placedBy = turn;
      turn = turn === 'white' ? 'black' : 'white';
      return placedBy;
    };

    // An alternating legal sequence makes XYZ phases 1/3/5/7 and a mixed
    // phase-0 line, both missing their shared intersection (0, 0, 4).
    expect(place(1, 0, 4)).toBe('white');
    for (let z = 0; z < 4; z++) {
      for (let pair = 0; pair <= z; pair++) {
        expect(place(0, 0, z)).toBe('black');
        expect(checkWin(board, modelA, 'black')).toBeNull();
        expect(place(0, 0, z)).toBe('white');
        expect(checkWin(board, modelA, 'white')).toBeNull();
      }
    }
    expect(place(2, 0, 4)).toBe('black');
    expect(place(3, 0, 4)).toBe('white');
    expect(place(4, 0, 4)).toBe('black');
    expect(checkWin(board, modelA, 'black')).toBeNull();
    expect(place(0, 0, 4)).toBe('white');

    const xyz: [number, number, number][] = Array.from({ length: 5 }, (_, z) => [0, 0, z]);
    const phase: [number, number, number][] = Array.from({ length: 5 }, (_, x) => [x, 0, 4]);
    expect(evaluateLineWin(xyz.map(([x, y, z]) => board[x][y][z]), xyz, modelA, 'white').map(win => win.type)).toEqual(['xyz']);
    expect(evaluateLineWin(phase.map(([x, y, z]) => board[x][y][z]), phase, modelA, 'white').map(win => win.type)).toEqual(['phase_same']);
    expect(checkWin(board, modelA, 'white')).toMatchObject({ type: 'phase_same', winner: 'white', cells: phase });
    expect(checkWin(board, settingsFor('B'), 'white')).toBeNull();
  });

  it('Model B keeps the first opposing win as fallback but prefers a later active-player win', () => {
    const modelB = settingsFor('B');
    const board = createEmptyBoard(modelB.boardSize);
    // Leave empty starting cells before the later winning lines.
    for (let z = 1; z <= 5; z++) {
      board[0][0][z] = { phase: 2, lastPlayer: 'black', streak: { white: 0, black: 1 } };
      board[1][0][z] = { phase: 3, lastPlayer: 'white', streak: { white: 1, black: 0 } };
    }
    const blackCoords = Array.from({ length: 5 }, (_, z) => [0, 0, z + 1]);
    const whiteCoords = Array.from({ length: 5 }, (_, z) => [1, 0, z + 1]);
    expect(checkWin(board, modelB, 'white')).toMatchObject({ type: 'phase_same', winner: 'white', cells: whiteCoords });
    expect(checkWin(board, modelB, 'black')).toMatchObject({ type: 'phase_same', winner: 'black', cells: blackCoords });

    board[1][0][3] = createEmptyBoard(1)[0][0][0];
    expect(checkWin(board, modelB, 'white')).toMatchObject({ type: 'phase_same', winner: 'black', cells: blackCoords });
  });

  it('Model A retains the first XYZ fallback when no phase line exists', () => {
    const modelA = settingsFor('A');
    const board = createEmptyBoard(modelA.boardSize);
    const phases = [0, 2, 4, 6, 8];
    for (let z = 1; z <= 5; z++) {
      board[0][0][z] = { phase: phases[z - 1], lastPlayer: 'white', streak: { white: 1, black: 0 } };
      board[1][0][z] = { phase: phases[z - 1], lastPlayer: 'black', streak: { white: 0, black: 1 } };
    }
    expect(checkWin(board, modelA, 'white')).toMatchObject({
      type: 'xyz', winner: 'white', cells: Array.from({ length: 5 }, (_, z) => [0, 0, z + 1]),
    });
  });

  for (const lineWinModel of ['A', 'B'] as const) {
    it(`should prioritize streak over line wins in Model ${lineWinModel}`, () => {
      let board = createEmptyBoard(settings.boardSize);

      for (let i = 0; i < 4; i++) {
        board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);
      }

      board = setCellState(board, 0, 2, 2, 4, 'white');
      board = setCellState(board, 1, 2, 2, 4, 'white');
      board = setCellState(board, 3, 2, 2, 4, 'white');
      board = setCellState(board, 4, 2, 2, 4, 'white');

      board = makeMove(board, 2, 2, 2, 'white', settings.maxPhases);

      const win = checkWin(board, settingsFor(lineWinModel), 'white');
      expect(win).not.toBeNull();
      expect(win?.type).toBe('streak');
    });
  }
});

describe('AI simulated move win checks', () => {
  it('matches full-board simulation for both models and players without mutating any cell', () => {
    for (const maxPhases of [3, 10]) {
      const size = 5;
      const empty = createEmptyBoard(size);
      let mixed = createEmptyBoard(size);
      for (let i = 0; i < 30; i++) {
        mixed = makeMove(mixed, i % 5, Math.floor(i / 5) % 5, (i * 3) % 5,
          i % 2 === 0 ? 'white' : 'black', maxPhases);
      }
      let streak = mixed;
      for (let i = 0; i < 4; i++) {
        streak = makeMove(streak, 4, 4, 4, 'white', maxPhases);
      }
      let line = createEmptyBoard(size);
      for (let x = 0; x < 4; x++) {
        line = makeMove(line, x, 0, 0, 'black', maxPhases);
      }
      const terminal = makeMove(line, 4, 0, 0, 'black', maxPhases);
      for (const board of [empty, mixed, streak, line, terminal]) {
        const before = JSON.stringify(board);
        for (const plane of board) {
          for (const row of plane) {
            for (const cell of row) {
              Object.freeze(cell.streak);
              Object.freeze(cell);
            }
            Object.freeze(row);
          }
          Object.freeze(plane);
        }
        Object.freeze(board);
        for (const model of ['A', 'B'] as const) {
          const settings = { ...settingsFor(model), maxPhases };
          for (const player of ['white', 'black'] as const) {
            for (let x = 0; x < size; x++) {
              for (let y = 0; y < size; y++) {
                for (let z = 0; z < size; z++) {
                  expect(checkSimulatedMoveWin(board, x, y, z, player, settings))
                    .toEqual(checkWin(makeMove(board, x, y, z, player, maxPhases), settings, player));
                }
              }
            }
          }
        }
        expect(JSON.stringify(board)).toBe(before);
      }
    }
  });
});

describe('AI localized own-win predicate', () => {
  it('retains the existing phase when claiming an occupied cell', () => {
    const settings = { ...settingsFor('B'), boardSize: 5, winLength: 3 };
    const board = createEmptyBoard(5);
    for (const x of [0, 2]) {
      board[x][0][0] = { phase: 2, lastPlayer: 'white', streak: { white: 1, black: 0 } };
    }
    board[1][0][0] = { phase: 1, lastPlayer: 'black', streak: { white: 0, black: 1 } };
    expect(checkWin(board, settings, 'white')).toBeNull();
    const wins = createSimulatedMoveWinPredicate(board, settings);
    expect(wins(1, 0, 0, 'white')).toBe(true);
    expect(wins(1, 0, 0, 'black')).toBe(false);
  });

  it('matches the full adjudicator across seeded nonterminal and terminal boards', () => {
    let seed = 0x13579bdf;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    let nonterminal = 0;
    let terminal = 0;
    let winningMoves = 0;
    let losingMoves = 0;
    for (let sample = 0; sample < 120; sample++) {
      const size = 5 + sample % 2;
      const settings: GameSettings = {
        ...settingsFor(sample % 2 === 0 ? 'A' : 'B'),
        boardSize: size,
        maxPhases: 2 + sample % 9,
        winLength: 3 + sample % 3,
        streakWinLength: 3 + sample % 7,
      };
      const board = createEmptyBoard(size);
      const density = [0.05, 0.25, 0.55, 0.9][sample % 4];
      for (const plane of board) {
        for (const row of plane) {
          for (const cell of row) {
            if (next() < density) {
              const player: Player = next() < 0.5 ? 'white' : 'black';
              cell.lastPlayer = player;
              cell.phase = Math.floor(next() * settings.maxPhases);
              cell.streak[player] = 1 + Math.floor(next() * (settings.streakWinLength - 1));
            }
            Object.freeze(cell.streak);
            Object.freeze(cell);
          }
          Object.freeze(row);
        }
        Object.freeze(plane);
      }
      Object.freeze(board);
      if (checkWin(board, settings, 'white')) terminal++;
      else nonterminal++;
      const wins = createSimulatedMoveWinPredicate(board, settings);
      for (let candidate = 0; candidate < 16; candidate++) {
        const x = Math.floor(next() * size);
        const y = Math.floor(next() * size);
        const z = Math.floor(next() * size);
        for (const player of ['white', 'black'] as const) {
          const expected = checkWin(makeMove(board, x, y, z, player, settings.maxPhases),
            settings, player)?.winner === player;
          expect(wins(x, y, z, player)).toBe(expected);
          if (expected) winningMoves++;
          else losingMoves++;
        }
      }
    }
    expect(nonterminal).toBeGreaterThan(0);
    expect(terminal).toBeGreaterThan(0);
    expect(winningMoves).toBeGreaterThan(0);
    expect(losingMoves).toBeGreaterThan(0);
  });
});

describe('Threat scan avoids work for impossible lines', () => {
  it('stops after two empty cells when a five-cell line can no longer qualify', () => {
    let reads = 0;
    const board = createEmptyBoard(6).map(plane => plane.map(row => new Proxy(row, {
      get(target, key, receiver) {
        if (typeof key === 'string' && /^[0-9]+$/.test(key)) reads++;
        return Reflect.get(target, key, receiver);
      },
    })));
    expect(detectThreats(board, TEST_SETTINGS)).toEqual([]);
    // 216 cells for streak pressure, then 392 valid lines × 2 cells.
    expect(reads).toBe(1000);
  });

  it('preserves same-phase and both wraparound threats including a captured or empty cell', () => {
    const cases = [
      { phases: [3, 3, 3, 3, 3], player: 'white' as const, missingPhase: 2, type: 'phase_4' },
      { phases: [8, 9, 0, 1, 2], player: 'black' as const, missingPhase: 9, type: 'xyz_4' },
      { phases: [2, 1, 0, 9, 8], player: 'white' as const, missingPhase: null, type: 'xyz_4' },
      { phases: [3, 3, 3, 3, 4], player: 'black' as const, missingPhase: 2, type: null },
    ];
    for (const fixture of cases) {
      const board = createEmptyBoard(5);
      const player = fixture.player;
      const other = player === 'white' ? 'black' : 'white';
      for (let x = 0; x < 5; x++) {
        if (x === 2 && fixture.missingPhase === null) continue;
        const owner = x === 2 ? other : player;
        board[x][0][0] = {
          phase: x === 2 ? fixture.missingPhase! : fixture.phases[x],
          lastPlayer: owner,
          streak: { white: owner === 'white' ? 1 : 0, black: owner === 'black' ? 1 : 0 },
        };
      }
      const before = JSON.stringify(board);
      for (const model of ['A', 'B'] as const) {
        const actual = detectThreats(board, { ...settingsFor(model), boardSize: 5 });
        if (fixture.type === null) {
          expect(actual).toEqual([]);
        } else {
          const label = player === 'white' ? '白' : '黒';
          expect(actual).toEqual([{
            type: fixture.type,
            player,
            cells: [[0,0,0],[1,0,0],[2,0,0],[3,0,0],[4,0,0]],
            description: fixture.type === 'phase_4'
              ? label + 'が同位相の 4 連を作っています。'
              : label + 'が位相階段の 4 連を作っています。',
          }]);
        }
      }
      expect(JSON.stringify(board)).toBe(before);
    }
  });
});
