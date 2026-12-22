export const SHARED_SOUNDS = Object.freeze({
  coin: Object.freeze([880, 1320, 0.12]),
  hit: Object.freeze([120, 45, 0.15]),
  shoot: Object.freeze([550, 110, 0.07]),
  win: Object.freeze([660, 1320, 0.3]),
  lose: Object.freeze([220, 65, 0.4]),
  move: Object.freeze([330, 440, 0.06]),
});
export const WAVES = Object.freeze(['square', 'triangle', 'sawtooth', 'sine']);
export const VOICE_LIMITS = Object.freeze({
  pitch: [0.5, 2],
  frequency: [30, 4000],
  length: [0.02, 0.6],
  delay: [0, 0.8],
  cues: 12,
  steps: 6,
  span: 1.2,
});
const CUE_NAME = /^[a-z][a-zA-Z0-9]{0,23}$/;
const WAVE_GAIN = { square: 0.035, sawtooth: 0.035, triangle: 0.07, sine: 0.08 };
const within = (value, [min, max]) => Number.isFinite(value) && value >= min && value <= max;
const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

function stepProblems(step, label) {
  if (!Array.isArray(step) || step.length < 3 || step.length > 5)
    return [`${label} must be [from, to, length, wave?, delay?]`];
  const [from, to, length, wave, delay] = step,
    problems = [];
  if (!within(from, VOICE_LIMITS.frequency) || !within(to, VOICE_LIMITS.frequency))
    problems.push(`${label} frequencies must be within ${VOICE_LIMITS.frequency.join('-')} Hz`);
  if (!within(length, VOICE_LIMITS.length))
    problems.push(`${label} length must be within ${VOICE_LIMITS.length.join('-')} s`);
  if (wave != null && !WAVES.includes(wave)) problems.push(`${label} wave is unknown`);
  if (delay != null && !within(delay, VOICE_LIMITS.delay))
    problems.push(`${label} delay must be within ${VOICE_LIMITS.delay.join('-')} s`);
  if (
    within(length, VOICE_LIMITS.length) &&
    within(delay ?? 0, VOICE_LIMITS.delay) &&
    (delay ?? 0) + length > VOICE_LIMITS.span
  )
    problems.push(`${label} must finish within ${VOICE_LIMITS.span} s`);
  return problems;
}

export function voiceProblems(voice) {
  if (!isRecord(voice)) return ['voice must be an object'];
  const problems = [];
  for (const key of Object.keys(voice))
    if (!['wave', 'pitch', 'cues'].includes(key)) problems.push(`unknown voice field ${key}`);
  if (voice.wave != null && !WAVES.includes(voice.wave)) problems.push('wave is unknown');
  if (voice.pitch != null && !within(voice.pitch, VOICE_LIMITS.pitch))
    problems.push(`pitch must be within ${VOICE_LIMITS.pitch.join('-')}`);
  if (voice.cues == null) return problems;
  if (!isRecord(voice.cues)) return [...problems, 'cues must be an object'];
  const names = Object.keys(voice.cues);
  if (names.length > VOICE_LIMITS.cues) problems.push(`at most ${VOICE_LIMITS.cues} cues`);
  for (const name of names) {
    const steps = voice.cues[name];
    if (!CUE_NAME.test(name)) problems.push(`cue name ${name} is invalid`);
    if (!Array.isArray(steps) || !steps.length || steps.length > VOICE_LIMITS.steps) {
      problems.push(`cue ${name} needs 1-${VOICE_LIMITS.steps} steps`);
      continue;
    }
    steps.forEach((step, index) => problems.push(...stepProblems(step, `cue ${name}[${index}]`)));
  }
  return problems;
}

export function voiceSounds(voice) {
  const cues = isRecord(voice) && isRecord(voice.cues) ? Object.keys(voice.cues) : [];
  return [...new Set([...Object.keys(SHARED_SOUNDS), ...cues])];
}

export function resolveSound(name, voice) {
  const usable = isRecord(voice) && !voiceProblems(voice).length ? voice : null;
  const cue = usable?.cues && Object.hasOwn(usable.cues, name) ? usable.cues[name] : null;
  const wave = usable?.wave ?? 'square';
  if (cue)
    return cue.map(([from, to, length, stepWave, delay]) => ({
      wave: stepWave ?? wave,
      from,
      to,
      length,
      delay: delay ?? 0,
    }));
  const [from, to, length] = Object.hasOwn(SHARED_SOUNDS, name)
      ? SHARED_SOUNDS[name]
      : SHARED_SOUNDS.move,
    pitch = usable?.pitch ?? 1;
  return [{ wave, from: from * pitch, to: to * pitch, length, delay: 0 }];
}

export function voiceSignature(voice) {
  return JSON.stringify(
    voiceSounds(voice)
      .sort()
      .map((name) => [name, resolveSound(name, voice)]),
  );
}

export class ArcadeAudio {
  constructor(enabled = false) {
    this.enabled = enabled;
    this.context = null;
    this.last = 0;
  }
  unlock() {
    if (!this.enabled) return;
    try {
      this.context ??= new (window.AudioContext || window.webkitAudioContext)();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      /* Audio is optional on restricted browsers. */
    }
  }
  setEnabled(value) {
    this.enabled = value;
    if (value) this.unlock();
    else if (this.context) void this.context.suspend().catch(() => {});
  }
  play(name, voice) {
    if (!this.enabled || !this.context || this.context.state !== 'running') return;
    const ctx = this.context,
      now = ctx.currentTime;
    if (name !== 'win' && name !== 'lose' && now - this.last < 0.025) return;
    this.last = now;
    for (const step of resolveSound(name, voice)) {
      const oscillator = ctx.createOscillator(),
        gain = ctx.createGain(),
        start = now + step.delay,
        stop = start + step.length;
      oscillator.type = step.wave;
      oscillator.frequency.setValueAtTime(step.from, start);
      oscillator.frequency.exponentialRampToValueAtTime(step.to, stop);
      gain.gain.setValueAtTime(WAVE_GAIN[step.wave], start);
      gain.gain.exponentialRampToValueAtTime(0.001, stop);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(stop);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    }
  }
}
