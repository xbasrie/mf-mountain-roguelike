// input.js — keyboard turns. Arrows, hjkl and yubn move (bump to attack);
// the rest are the tactical verbs the encounter panel offers.
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

export function bindInput(onAction, onNewSeed) {
  window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.key === 'N') { onNewSeed(); return; }        // shift+N: new seed
    if (e.key === 'B') { e.preventDefault(); onAction({ type: 'brace' }); return; }
    if (MOVES[key] && !(key === 'n')) { e.preventDefault(); onAction({ type: 'move', dx: MOVES[key][0], dy: MOVES[key][1] }); return; }
    if (key === 'n') { onAction({ type: 'move', dx: 1, dy: 1 }); return; }
    const verbs = {
      '.': 'wait', ' ': 'wait', B: 'brace', f: 'throw', e: 'eat',
      q: 'tonic', Enter: 'interact', g: 'interact',
    };
    const verb = verbs[e.key] || verbs[key];
    if (verb) { e.preventDefault(); onAction({ type: verb }); }
  });
}
