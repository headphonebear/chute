// Everything the player reads. German for German browsers, English for the rest.
// ?lang=de or ?lang=en overrides that.
const de = {
  width: 'Breite', depth: 'Tiefe', speed: 'Tempo', calm: 'Gemütlich', rising: 'Steigend', start: 'START', menu: 'Menü',
  menuHelp: 'Wählen: Pfeile oder Stick · Start: Enter / A',
  next: 'Nächster Stein', layers: 'Ebenen', pieces: 'Steine',
  over: 'Schacht voll! Neue Runde: Leertaste / Enter / A · Menü: M / Y',
  paused: 'Pause. Weiter: Leertaste / Enter / A · Menü: M / Y',
  touchOver: 'Schacht voll!<br>Tippen für eine neue Runde', touchPaused: 'Pause<br>Tippen zum Weiterspielen',
  touchHelp: 'Ein Finger zieht den Stein · zwei Finger drehen die Ansicht',
  turn: 'drehen', tip: 'kippen', drop: 'FALLEN',
  noWebGL: 'Dieser Browser kann kein WebGL (3D). Am PC: Grafikbeschleunigung an?',
  help: `Schieben: <b>Pfeile</b> · Drehen: <b>A/D</b> · Kippen: <b>W/S</b> · Fallen lassen: <b>Leertaste</b> · Pause: <b>Esc</b>
    · Ansicht: <b>Q/E</b>, <b>Y/X</b>, zurück <b>T</b> · Farben: <b>C</b><br>
    Controller: linker Stick · <b>X/B</b> · <b>LB/RB</b> · <b>A</b> · <b>☰</b> · rechter Stick, zurück <b>Y</b> · Farben <b>⧉</b>`,
};
const en = {
  width: 'Width', depth: 'Depth', speed: 'Speed', calm: 'Calm', rising: 'Rising', start: 'START', menu: 'Menu',
  menuHelp: 'Choose: arrows or stick · Start: Enter / A',
  next: 'Next piece', layers: 'Layers', pieces: 'Pieces',
  over: 'The shaft is full! New round: Space / Enter / A · Menu: M / Y',
  paused: 'Paused. Go on: Space / Enter / A · Menu: M / Y',
  touchOver: 'The shaft is full!<br>Tap for a new round', touchPaused: 'Paused<br>Tap to go on',
  touchHelp: 'One finger drags the piece · two fingers turn the view',
  turn: 'turn', tip: 'tip', drop: 'DROP',
  noWebGL: 'This browser cannot do WebGL (3D). On a PC: is graphics acceleration on?',
  help: `Slide: <b>arrows</b> · Turn: <b>A/D</b> · Tip: <b>W/S</b> · Drop: <b>Space</b> · Pause: <b>Esc</b>
    · View: <b>Q/E</b>, <b>Z/X</b>, reset <b>T</b> · Colours: <b>C</b><br>
    Controller: left stick · <b>X/B</b> · <b>LB/RB</b> · <b>A</b> · <b>☰</b> · right stick, reset <b>Y</b> · colours <b>⧉</b>`,
};
const wish = new URLSearchParams(location.search).get('lang') ?? navigator.language;
export const lang = wish.startsWith('de') ? 'de' : 'en';
export const text = { de, en }[lang];
