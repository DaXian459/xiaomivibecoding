const AquariumSound = (() => {
  const key = 'my-aquarium.audio';
  const prefs = { music: false, effects: false, muted: false, musicVolume: 40, effectsVolume: 55 };
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    for (const [name, initial] of Object.entries(prefs)) {
      const value = stored?.[name];
      if (typeof initial === 'boolean' && typeof value === 'boolean') prefs[name] = value;
      if (typeof initial === 'number' && Number.isFinite(value)) prefs[name] = Math.max(0, Math.min(100, value));
    }
  } catch { /* In private browsing, settings can still be used for this session. */ }

  const tracks = new Map();
  const effects = new Set();
  let theme = location.hash === '#marine' ? 'reef' : 'freshwater';
  let fadeFrame = 0;
  let away = false;
  const audible = () => !away && !document.hidden && !prefs.muted;
  function track(name) {
    if (!tracks.has(name)) {
      const player = new Audio();
      player.preload = 'none';
      player.loop = true;
      player.src = 'assets/audio/' + name + '.ogg';
      tracks.set(name, { player, level: 0, pending: false });
    }
    return tracks.get(name);
  }
  function volumes() {
    for (const { player, level } of tracks.values()) player.volume = level * prefs.musicVolume / 100;
    for (const player of effects) player.volume = prefs.effectsVolume / 100;
  }
  function stopEffects() {
    for (const player of effects) player.pause();
    effects.clear();
  }
  function syncMusic() {
    cancelAnimationFrame(fadeFrame);
    if (!audible() || !prefs.music) {
      for (const entry of tracks.values()) {
        entry.player.pause();
        entry.level = 0;
      }
      return;
    }
    const selected = track(theme);
    if (selected.player.paused && !selected.pending) {
      selected.player.volume = selected.level * prefs.musicVolume / 100;
      selected.pending = true;
      selected.player.play().catch(() => {}).finally(() => { selected.pending = false; });
    }
    const start = performance.now();
    const levels = [...tracks.values()].map(entry => [entry, entry.level]);
    function fade(now) {
      const progress = Math.max(0, Math.min(1, (now - start) / 1500));
      for (const [entry, initial] of levels) {
        const target = entry === selected ? 1 : 0;
        entry.level = initial + (target - initial) * progress;
        entry.player.volume = entry.level * prefs.musicVolume / 100;
        if (progress === 1 && !target) entry.player.pause();
      }
      if (progress < 1) fadeFrame = requestAnimationFrame(fade);
    }
    fade(start);
  }
  function effect(name) {
    if (!audible() || !prefs.effects || !prefs.effectsVolume) return;
    if (effects.size >= 4) {
      const first = effects.values().next().value;
      first.pause();
      effects.delete(first);
    }
    const player = new Audio('assets/audio/' + name + '.wav');
    effects.add(player);
    player.volume = prefs.effectsVolume / 100;
    const release = () => effects.delete(player);
    player.addEventListener('ended', release, { once: true });
    player.play().catch(release);
  }
  const toggle = document.getElementById('sound-toggle');
  const enabled = () => !prefs.muted && (prefs.music || prefs.effects);
  function renderToggle() {
    toggle.setAttribute('aria-pressed', String(enabled()));
    toggle.title = enabled() ? '关闭声音' : '开启声音';
  }
  toggle.addEventListener('click', () => {
    const on = !enabled();
    prefs.muted = !on;
    if (on) {
      prefs.music = prefs.effects = true;
      prefs.musicVolume ||= 40;
      prefs.effectsVolume ||= 55;
    } else {
      stopEffects();
    }
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
    renderToggle();
    syncMusic();
  });
  renderToggle();
  function retryMusic() {
    if (audible() && prefs.music && track(theme).player.paused) syncMusic();
  }
  document.addEventListener('click', retryMusic, true);
  document.addEventListener('keydown', retryMusic, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopEffects(); syncMusic(); });
  window.addEventListener('pagehide', () => { away = true; stopEffects(); syncMusic(); });
  window.addEventListener('pageshow', () => { away = false; syncMusic(); });
  return { effect, visit(hash) {
    const next = hash === '#marine' ? 'reef' : hash === '#aquarium' ? 'freshwater' : theme;
    if (next !== theme) { theme = next; syncMusic(); }
  } };
})();
