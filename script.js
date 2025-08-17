//======== Game State ===========
const SIZE = 8;
let board = []; // 8x8 cells: { piece: { owner: 'player'|'ai', king: boolean } | null }
let currentPlayer = "player";
let selected = null; // {row, col}
let legalMovesForSelected = []; // Array of moves
let playerScore = 0;
let aiScore = 0;
let aiDepth = 1;

const boardEl = document.getElementById("board");
const pScoreEl = document.getElementById("pScore");
const aScoreEl = document.getElementById("aScore");
const turnLabelEl = document.getElementById("turnLabel");
const resetBtn = document.getElementById("resetBtn");

function newGame() {
  playerScore = 0;
  aiScore = 0;
  currentPlayer = "player";
  initBoard();
  render();
  updateHUD();
}

// ==== Initiate the board with pieces =======
function initBoard() {
  board = Array(SIZE)
    .fill()
    .map(() =>
      Array(SIZE)
        .fill()
        .map(() => ({ piece: null }))
    );

  // AI pieces (black) rows 0..2 on dark squares
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (((r + c) & 1) === 1) {
        board[r][c].piece = { owner: "ai", king: false };
      }
    }
  }
  // Player pieces (red) rows 5..7 on dark squares
  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (((r + c) & 1) === 1) {
        board[r][c].piece = { owner: "player", king: false };
      }
    }
  }
  selected = null;
  legalMovesForSelected = [];
}

// == Updates scores and turn on the UI
function updateHUD() {
  pScoreEl.textContent = String(playerScore);
  aScoreEl.textContent = String(aiScore);
  turnLabelEl.textContent = currentPlayer === "player" ? "Player" : "AI";
}

function isInside(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

// ==== Directions of moves =====
function getDirs(piece) {
  if (piece.king)
    return [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
  return piece.owner === "player"
    ? [
        [-1, -1],
        [-1, 1],
      ]
    : [
        [1, -1],
        [1, 1],
      ];
}

function cloneBoard(b) {
  return b.map((row) => row.map((cell) => ({ piece: cell.piece ? { ...cell.piece } : null })));
}

// --- Move Generation ---
function getAllMoves(b, owner) {
  // First collect all capture sequences (mandatory capture rule)
  let captures = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const pc = b[r][c].piece;
      if (!pc || pc.owner !== owner) continue;
      const caps = getCaptureSequencesForPiece(b, r, c);
      captures.push(...caps);
    }
  }
  if (captures.length > 0) return captures; // mandatory

  // Otherwise normal moves
  let normals = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const pc = b[r][c].piece;
      if (!pc || pc.owner !== owner) continue;
      const dirs = getDirs(pc);
      for (const [dr, dc] of dirs) {
        const nr = r + dr,
          nc = c + dc;
        if (isInside(nr, nc) && !b[nr][nc].piece) {
          normals.push({ from: { r, c }, to: { r: nr, c: nc }, jumped: [] });
        }
      }
    }
  }
  return normals;
}

function getCaptureSequencesForPiece(b, r, c) {
  const startPiece = b[r][c].piece;
  if (!startPiece) return [];
  const results = [];
  // DFS to build multi-jump sequences
  function dfs(boardState, cr, cc, accJumped) {
    const piece = boardState[cr][cc].piece;
    if (!piece) return;
    const dirs = getDirs(piece);
    let extended = false;
    for (const [dr, dc] of dirs) {
      const mr = cr + dr,
        mc = cc + dc; // mid (opponent)
      const lr = cr + 2 * dr,
        lc = cc + 2 * dc; // landing
      if (!isInside(mr, mc) || !isInside(lr, lc)) continue;
      const midPiece = boardState[mr][mc].piece;
      if (midPiece && midPiece.owner !== piece.owner && !boardState[lr][lc].piece) {
        // simulate this capture
        const next = cloneBoard(boardState);
        // move piece
        next[lr][lc].piece = { ...piece };
        next[cr][cc].piece = null;
        // remove captured
        next[mr][mc].piece = null;
        // crown if reaches back rank
        maybeCrown(next, lr, lc);

        dfs(next, lr, lc, [...accJumped, { r: mr, c: mc }]);
        extended = true;
      }
    }
    if (!extended) {
      if (accJumped.length > 0) {
        results.push({ from: { r, c }, to: { r: cr, c: cc }, jumped: accJumped.slice() });
      }
    }
  }
  dfs(b, r, c, []);
  return results;
}

// --- Apply move, with scoring & crowning ---
function maybeCrown(b, r, c) {
  const p = b[r][c].piece;
  if (!p || p.king) return;
  if (p.owner === "player" && r === 0) {
    p.king = true;
  }
  if (p.owner === "ai" && r === SIZE - 1) {
    p.king = true;
  }
}

function applyMove(b, move) {
  const nb = cloneBoard(b);
  const { from, to, jumped } = move;
  const piece = nb[from.r][from.c].piece;
  nb[from.r][from.c].piece = null;
  nb[to.r][to.c].piece = piece;
  // remove captured pieces
  for (const j of jumped) {
    if (nb[j.r][j.c].piece) {
      if (piece.owner === "player") playerScore++;
      else aiScore++;
    }
    nb[j.r][j.c].piece = null;
  }
  // crown if hits back rank
  maybeCrown(nb, to.r, to.c);
  return nb;
}

// --- Rendering & Interaction ---
function render() {
  boardEl.innerHTML = "";
  const playerHasCapture = getAllMoves(board, "player").some((m) => m.jumped.length > 0);

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cellEl = document.createElement("div");
      cellEl.className = "cell " + (((r + c) & 1) === 1 ? "dark" : "light");
      cellEl.dataset.r = r;
      cellEl.dataset.c = c;

      // piece rendering
      const piece = board[r][c].piece;
      if (piece) {
        const pEl = document.createElement("div");
        pEl.className = "piece " + (piece.owner === "player" ? "player" : "ai") + (piece.king ? " king" : "");
        cellEl.appendChild(pEl);
      }

      // selection ring
      if (selected && selected.r === r && selected.c === c) {
        const ring = document.createElement("div");
        ring.className = "selected-ring";
        cellEl.appendChild(ring);
      }

      // move hints for current selection
      if (selected) {
        const hints = legalMovesForSelected.filter((m) => m.to.r === r && m.to.c === c);
        if (hints.length > 0) {
          const hint = document.createElement("div");
          hint.className = "move-hint";
          cellEl.appendChild(hint);
        }
      }

      // Click handling
      cellEl.addEventListener("click", () => onCellClick(r, c, playerHasCapture));
      boardEl.appendChild(cellEl);
    }
  }
  updateHUD();
}

function onCellClick(r, c, playerHasCapture) {
  if (currentPlayer !== "player") return; // ignore when AI's turn
  const here = board[r][c];
  const piece = here.piece;

  // Selecting your own piece
  if (piece && piece.owner === "player") {
    selected = { r, c };
    // compute legal moves for this piece only (respecting mandatory capture)
    const allMoves = getAllMoves(board, "player");
    const forThis = allMoves.filter((m) => m.from.r === r && m.from.c === c);
    legalMovesForSelected = forThis;
    render();
    return;
  }

  // Attempt to move to empty square if a piece is selected
  if (selected && !piece) {
    const mv = legalMovesForSelected.find((m) => m.to.r === r && m.to.c === c);
    if (!mv) return; // illegal target

    // Apply move
    board = applyMove(board, mv);

    // If we performed a capture, check if multi-capture continues for that same piece
    if (mv.jumped.length > 0) {
      // compute additional captures from new location for the just-moved piece only
      const moreCaps = getCaptureSequencesForPiece(board, mv.to.r, mv.to.c);
      if (moreCaps.length > 0) {
        selected = { r: mv.to.r, c: mv.to.c };
        legalMovesForSelected = moreCaps; // must continue jumping
        render();
        return; // still player's turn
      }
    }

    // End player's turn
    selected = null;
    legalMovesForSelected = [];
    currentPlayer = "ai";
    render();
    setTimeout(aiTurn, 200);
  }
}

// --- AI (Minimax + Alpha-Beta) ---
function evaluate(b) {
  // Simple heuristic: men=100, king=180, + small mobility bonus
  let score = 0;
  let aiMoves = getAllMoves(b, "ai").length;
  let plMoves = getAllMoves(b, "player").length;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = b[r][c].piece;
      if (!p) continue;
      const val = p.king ? 180 : 100;
      score += p.owner === "ai" ? val : -val;
    }
  }
  score += 2 * (aiMoves - plMoves); // mobility
  return score;
}

function minimaxAB(b, depth, alpha, beta, maximizing) {
  const me = maximizing ? "ai" : "player";
  const moves = getAllMoves(b, me);
  const noMoves = moves.length === 0;
  if (depth === 0 || noMoves) {
    // If no moves, big loss/win
    if (noMoves) {
      const final = evaluate(b);
      return { score: maximizing ? -99999 : 99999 };
    }
    return { score: evaluate(b) };
  }

  let bestMove = null;
  if (maximizing) {
    let bestScore = -Infinity;
    for (const m of moves) {
      const nb = applyMove(b, m);
      const sc = minimaxAB(nb, depth - 1, alpha, beta, false).score;
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = m;
      }
      alpha = Math.max(alpha, sc);
      if (beta <= alpha) break; // prune
    }
    return { score: bestScore, move: bestMove };
  } else {
    let bestScore = Infinity;
    for (const m of moves) {
      const nb = applyMove(b, m);
      const sc = minimaxAB(nb, depth - 1, alpha, beta, true).score;
      if (sc < bestScore) {
        bestScore = sc;
        bestMove = m;
      }
      beta = Math.min(beta, sc);
      if (beta <= alpha) break; // prune
    }
    return { score: bestScore, move: bestMove };
  }
}

function aiTurn() {
  // Small safety: if game already over or no moves, return control.
  const moves = getAllMoves(board, "ai");
  if (moves.length === 0) {
    endIfGameOver();
    currentPlayer = "player";
    updateHUD();
    return;
  }

  // Depth can be tuned; 5 is stronger but slower.
  const { move } = minimaxAB(board, aiDepth, -Infinity, Infinity, true);
  if (move) {
    board = applyMove(board, move);
    // If AI captured, try to continue multi-captures automatically for that same piece
    if (move.jumped.length > 0) {
      const cont = getCaptureSequencesForPiece(board, move.to.r, move.to.c);
      if (cont.length > 0) {
        // choose best continuation greedily (optional)
        let best = cont[0];
        let bestScore = -Infinity;
        for (const m of cont) {
          const nb = applyMove(board, m);
          const sc = evaluate(nb);
          if (sc > bestScore) {
            bestScore = sc;
            best = m;
          }
        }
        board = applyMove(board, best);
      }
    }
  }
  currentPlayer = "player";
  render();
  endIfGameOver();
}

function endIfGameOver() {
  const playerPieces = countPieces(board, "player");
  const aiPieces = countPieces(board, "ai");
  const playerMoves = getAllMoves(board, "player").length;
  const aiMoves = getAllMoves(board, "ai").length;
  let msg = "";
  if (playerPieces === 0 || playerMoves === 0) {
    msg = "AI wins!";
  } else if (aiPieces === 0 || aiMoves === 0) {
    msg = "Player wins!";
  }
  if (msg) {
    setTimeout(() => {
      alert(msg);
    }, 50);
  }
}

function countPieces(b, owner) {
  let n = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const p = b[r][c].piece;
      if (p && p.owner === owner) n++;
    }
  return n;
}

// Boot
newGame();


// ==========   UI Updates =============
resetBtn.addEventListener("click", () => {
  newGame();
});

document.getElementById("easyBtn").addEventListener("click", () => {
  aiDepth = 1;
  document.getElementById("easyBtn").classList.add("active");
  document.getElementById("hardBtn").classList.remove("active");
});

document.getElementById("hardBtn").addEventListener("click", () => {
  aiDepth = 5;
  document.getElementById("hardBtn").classList.add("active");
  document.getElementById("easyBtn").classList.remove("active");
});
