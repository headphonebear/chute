// Everything the player reads. German for German browsers, English for the rest.
// ?lang=de or ?lang=en overrides that.
const de = {
  next: 'Nächster Stein', layers: 'Ebenen', pieces: 'Steine',
  over: 'Schacht voll! Neue Runde: Leertaste / Enter / A',
  paused: 'Pause. Weiter: Leertaste / Enter / A',
  noWebGL: 'Dieser Browser kann kein WebGL (3D). Am PC: Grafikbeschleunigung an?',
  help: `Schieben: <b>Pfeile</b> · Drehen: <b>A/D</b> · Kippen: <b>W/S</b> · Fallen lassen: <b>Leertaste</b> · Pause: <b>Esc</b>
    · Ansicht: <b>Q/E</b>, <b>Y/X</b>, zurück <b>T</b> · Farben: <b>C</b><br>
    Controller: linker Stick · <b>X/B</b> · <b>LB/RB</b> · <b>A</b> · <b>☰</b> · rechter Stick, zurück <b>Y</b> · Farben <b>⧉</b>`,
};
const en = {
  next: 'Next piece', layers: 'Layers', pieces: 'Pieces',
  over: 'The shaft is full! New round: Space / Enter / A',
  paused: 'Paused. Go on: Space / Enter / A',
  noWebGL: 'This browser cannot do WebGL (3D). On a PC: is graphics acceleration on?',
  help: `Slide: <b>arrows</b> · Turn: <b>A/D</b> · Tip: <b>W/S</b> · Drop: <b>Space</b> · Pause: <b>Esc</b>
    · View: <b>Q/E</b>, <b>Z/X</b>, reset <b>T</b> · Colours: <b>C</b><br>
    Controller: left stick · <b>X/B</b> · <b>LB/RB</b> · <b>A</b> · <b>☰</b> · right stick, reset <b>Y</b> · colours <b>⧉</b>`,
};
const wish = new URLSearchParams(location.search).get('lang') ?? navigator.language;
export const lang = wish.startsWith('de') ? 'de' : 'en';
export const text = { de, en }[lang];
