// main.js — boot: read the seed (and screenshot staging) from the URL,
// build the pass, wire keyboard turns to the engine, render after each.
import { newGame, act } from './engine.js';
import { render } from './render.js';
import { bindInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'high-pass';
const state = newGame(seed);
if (params.get('shot')) stageShot(state, params.get('shot'));

const els = {
  map: document.getElementById('map'),
  seedline: document.getElementById('seedline'),
  banner: document.getElementById('banner'),
  quest: document.getElementById('quest'),
  encounter: document.getElementById('encounter'),
  status: document.getElementById('status'),
  regions: document.getElementById('regions'),
  log: document.getElementById('log'),
  keys: document.getElementById('keys'),
  overlay: document.getElementById('overlay'),
  overlayCard: document.getElementById('overlay-card'),
};

render(state, els);
bindInput(
  (action) => { act(state, action); render(state, els); },
  () => {
    const next = 'seed-' + Math.floor(Math.random() * 100000);
    location.search = '?seed=' + next;
  },
);
