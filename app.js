import { BasicPitch, outputToNotesPoly, noteFramesToTime }
  from 'https://cdn.jsdelivr.net/npm/@spotify/basic-pitch@1.0.1/+esm';

const SR = 22050;
const $ = id => document.getElementById(id);
let groups = [], offset = 0, capo = 0, ac, model;

function render() {
  $('tab').textContent = tablatura(groups) +
    (capo ? '\n\nCejilla en traste ' + capo + ' (los números se cuentan desde la cejilla)' : '');
  $('notas').replaceChildren(...groups.flatMap(g => g.map(n => {
    const b = document.createElement('button');
    b.textContent = NOM[n.m % 12] + ' · ' + CUERDAS[n.p.s] + n.p.f;
    b.onclick = () => { mover(n, g, offset); render(); };
    return b;
  })));
}

$('go').onclick = async () => {
  const file = $('file').files[0], msg = $('msg');
  if (!file) { msg.textContent = 'Primero elige un archivo.'; return; }
  $('go').disabled = true;
  $('res').hidden = true;
  try {
    ac = ac || new AudioContext();
    msg.textContent = 'Leyendo el audio…';
    const buf = await ac.decodeAudioData(await file.arrayBuffer());
    const ini = Math.max(0, +$('ini').value || 0);
    const dur = Math.min(60, +$('dur').value || 30, buf.duration - ini);
    if (dur <= 0.2) throw new Error('El segundo de inicio está fuera del audio.');
    const oc = new OfflineAudioContext(1, Math.ceil(dur * SR), SR), src = oc.createBufferSource();
    src.buffer = buf;
    src.connect(oc.destination);
    src.start(0, ini, dur);
    const audio = await oc.startRendering();

    msg.textContent = 'Cargando el modelo…';
    model = model || new BasicPitch(new URL('model/model.json', location.href).href);
    const frames = [], onsets = [];
    await model.evaluateModel(audio,
      (f, o) => { frames.push(...f); onsets.push(...o); },
      p => { msg.textContent = 'Analizando… ' + Math.round(p * 100) + '%'; });

    // Más a la derecha: umbrales más altos, menos notas
    const s = +$('sens').value;
    const notes = noteFramesToTime(
      outputToNotesPoly(frames, onsets, 0.25 + s * 0.05, 0.15 + s * 0.03, 5, true, 1400, 70))
      .map(n => ({ m: n.pitchMidi, t: n.startTimeSeconds, d: n.durationSeconds, a: n.amplitude }));

    capo = Math.max(0, Math.min(9, +$('cej').value || 0));
    offset = +$('afi').value + capo;
    groups = posiciones(agrupar(notes, +$('voces').value), offset);
    if (!groups.length) { msg.textContent = 'No encontré notas claras. Baja el control de ruido.'; return; }
    msg.textContent = groups.flat().length + ' notas detectadas. Compáralas de oído.';
    render();
    $('res').hidden = false;
  } catch (e) {
    model = null;
    msg.textContent = 'Algo falló: ' + e.message;
  } finally {
    $('go').disabled = false;
  }
};

$('play').onclick = () => {
  ac = ac || new AudioContext();
  ac.resume();
  const t0 = ac.currentTime + 0.1;
  for (const n of groups.flat()) {
    const o = ac.createOscillator(), g = ac.createGain(), t = t0 + n.t, d = Math.max(0.12, n.d);
    o.type = 'triangle';
    o.frequency.value = 440 * 2 ** ((n.m - 69) / 12);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + d);
  }
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('tab').textContent);
    $('msg').textContent = 'Tablatura copiada.';
  } catch (e) {
    $('msg').textContent = 'No se pudo copiar; selecciona el texto a mano.';
  }
};
