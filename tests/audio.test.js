import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ArcadeAudio,
  SHARED_SOUNDS,
  VOICE_LIMITS,
  WAVES,
  resolveSound,
  voiceProblems,
  voiceSignature,
  voiceSounds,
} from '../src/shared/audio.js';

function fakeAudioContext(state = 'running') {
  const log = { oscillators: [], resumed: 0, suspended: 0 };
  class FakeContext {
    constructor() {
      this.state = state;
      this.currentTime = 10;
      this.destination = { name: 'destination' };
      log.context = this;
    }
    resume() {
      log.resumed++;
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      log.suspended++;
      this.state = 'suspended';
      return Promise.resolve();
    }
    createOscillator() {
      const oscillator = {
        type: 'sine',
        calls: [],
        connected: [],
        disconnected: 0,
        frequency: {
          setValueAtTime: (value, at) => oscillator.calls.push(['set', value, at]),
          exponentialRampToValueAtTime: (value, at) => oscillator.calls.push(['ramp', value, at]),
        },
        connect: (node) => oscillator.connected.push(node),
        disconnect: () => oscillator.disconnected++,
        start: (at) => (oscillator.startedAt = at),
        stop: (at) => (oscillator.stoppedAt = at),
      };
      log.oscillators.push(oscillator);
      return oscillator;
    }
    createGain() {
      const gain = {
        calls: [],
        disconnected: 0,
        gain: {
          setValueAtTime: (value, at) => gain.calls.push(['set', value, at]),
          exponentialRampToValueAtTime: (value, at) => gain.calls.push(['ramp', value, at]),
        },
        connect: (node) => (gain.connectedTo = node),
        disconnect: () => gain.disconnected++,
      };
      (log.gains ??= []).push(gain);
      return gain;
    }
  }
  return { FakeContext, log };
}

function withWindow(value, run) {
  const previous = globalThis.window;
  globalThis.window = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}

test('the six shared sounds keep their original square tones without a voice', () => {
  assert.deepEqual(Object.keys(SHARED_SOUNDS), ['coin', 'hit', 'shoot', 'win', 'lose', 'move']);
  assert.deepEqual(resolveSound('coin'), [
    { wave: 'square', from: 880, to: 1320, length: 0.12, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('hit'), [
    { wave: 'square', from: 120, to: 45, length: 0.15, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('shoot'), [
    { wave: 'square', from: 550, to: 110, length: 0.07, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('win'), [
    { wave: 'square', from: 660, to: 1320, length: 0.3, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('lose'), [
    { wave: 'square', from: 220, to: 65, length: 0.4, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('move'), [
    { wave: 'square', from: 330, to: 440, length: 0.06, delay: 0 },
  ]);
});

test('unknown names and inherited object keys fall back to the move tone', () => {
  assert.deepEqual(resolveSound('nope'), resolveSound('move'));
  assert.deepEqual(resolveSound('constructor'), resolveSound('move'));
  assert.deepEqual(resolveSound('toString', { cues: {} }), resolveSound('move'));
});

test('a voice recolours the shared sounds with its wave and pitch', () => {
  const voice = { wave: 'triangle', pitch: 1.5 };
  assert.deepEqual(voiceProblems(voice), []);
  assert.deepEqual(resolveSound('coin', voice), [
    { wave: 'triangle', from: 1320, to: 1980, length: 0.12, delay: 0 },
  ]);
  assert.deepEqual(resolveSound('lose', { pitch: 0.5 }), [
    { wave: 'square', from: 110, to: 32.5, length: 0.4, delay: 0 },
  ]);
});

test('a cue plays its own steps and may replace a shared sound for that game', () => {
  const voice = {
    wave: 'sine',
    pitch: 2,
    cues: {
      chime: [
        [660, 990, 0.08],
        [990, 1320, 0.12, 'triangle', 0.08],
      ],
      coin: [[200, 400, 0.1, 'sawtooth']],
    },
  };
  assert.deepEqual(voiceProblems(voice), []);
  assert.deepEqual(resolveSound('chime', voice), [
    { wave: 'sine', from: 660, to: 990, length: 0.08, delay: 0 },
    { wave: 'triangle', from: 990, to: 1320, length: 0.12, delay: 0.08 },
  ]);
  assert.deepEqual(resolveSound('coin', voice), [
    { wave: 'sawtooth', from: 200, to: 400, length: 0.1, delay: 0 },
  ]);
  assert.deepEqual(voiceSounds(voice), ['coin', 'hit', 'shoot', 'win', 'lose', 'move', 'chime']);
  assert.deepEqual(voiceSounds(), Object.keys(SHARED_SOUNDS));
});

test('voice problems name every malformed field', () => {
  assert.deepEqual(voiceProblems(null), ['voice must be an object']);
  assert.deepEqual(voiceProblems([]), ['voice must be an object']);
  assert.deepEqual(voiceProblems({ wave: 'noise' }), ['wave is unknown']);
  assert.deepEqual(voiceProblems({ pitch: 3 }), ['pitch must be within 0.5-2']);
  assert.deepEqual(voiceProblems({ pitch: NaN }), ['pitch must be within 0.5-2']);
  assert.deepEqual(voiceProblems({ volume: 2 }), ['unknown voice field volume']);
  assert.deepEqual(voiceProblems({ cues: [] }), ['cues must be an object']);
  assert.deepEqual(voiceProblems({ cues: { 'Bad-name': [[440, 440, 0.1]] } }), [
    'cue name Bad-name is invalid',
  ]);
  assert.deepEqual(voiceProblems({ cues: { empty: [] } }), ['cue empty needs 1-6 steps']);
  assert.deepEqual(voiceProblems({ cues: { text: 'beep' } }), ['cue text needs 1-6 steps']);
  assert.deepEqual(
    voiceProblems({ cues: { long: Array.from({ length: 7 }, () => [440, 440, 0.1]) } }),
    ['cue long needs 1-6 steps'],
  );
  assert.deepEqual(voiceProblems({ cues: { short: [[440, 440]] } }), [
    'cue short[0] must be [from, to, length, wave?, delay?]',
  ]);
  assert.deepEqual(voiceProblems({ cues: { low: [[10, 440, 0.1]] } }), [
    'cue low[0] frequencies must be within 30-4000 Hz',
  ]);
  assert.deepEqual(voiceProblems({ cues: { slow: [[440, 440, 2]] } }), [
    'cue slow[0] length must be within 0.02-0.6 s',
  ]);
  assert.deepEqual(voiceProblems({ cues: { odd: [[440, 440, 0.1, 'noise']] } }), [
    'cue odd[0] wave is unknown',
  ]);
  assert.deepEqual(voiceProblems({ cues: { late: [[440, 440, 0.1, 'sine', 5]] } }), [
    'cue late[0] delay must be within 0-0.8 s',
  ]);
  assert.deepEqual(voiceProblems({ cues: { tail: [[440, 440, 0.6, 'sine', 0.8]] } }), [
    'cue tail[0] must finish within 1.2 s',
  ]);
  const crowded = Object.fromEntries(
    Array.from({ length: VOICE_LIMITS.cues + 1 }, (_, i) => [`cue${i}`, [[440, 440, 0.1]]]),
  );
  assert.deepEqual(voiceProblems({ cues: crowded }), ['at most 12 cues']);
  assert.deepEqual(WAVES, ['square', 'triangle', 'sawtooth', 'sine']);
});

test('an invalid voice is ignored so play never throws on bad data', () => {
  const broken = { wave: 'noise', pitch: 9, cues: { coin: [[1, 2, 3]] } };
  assert.ok(voiceProblems(broken).length >= 3);
  assert.deepEqual(resolveSound('coin', broken), resolveSound('coin'));
  assert.deepEqual(resolveSound('coin', 'triangle'), resolveSound('coin'));
});

test('signatures tell voices apart and ignore key order of equal voices', () => {
  const a = { wave: 'triangle', pitch: 1.2, cues: { chime: [[660, 990, 0.08]] } };
  const same = { cues: { chime: [[660, 990, 0.08]] }, pitch: 1.2, wave: 'triangle' };
  assert.equal(voiceSignature(a), voiceSignature(same));
  assert.notEqual(voiceSignature(a), voiceSignature({ ...a, pitch: 1.3 }));
  assert.notEqual(voiceSignature(a), voiceSignature({ ...a, wave: 'sine' }));
  assert.notEqual(voiceSignature(a), voiceSignature({ ...a, cues: { chime: [[660, 991, 0.08]] } }));
  assert.equal(voiceSignature(), voiceSignature({}));
});

test('play schedules one oscillator per step and cleans each up when it ends', () => {
  const { FakeContext, log } = fakeAudioContext();
  withWindow({ AudioContext: FakeContext }, () => {
    const audio = new ArcadeAudio(true);
    audio.unlock();
    audio.play('chime', {
      cues: {
        chime: [
          [660, 990, 0.08],
          [990, 1320, 0.12, 'triangle', 0.08],
        ],
      },
    });
    assert.equal(log.oscillators.length, 2);
    const [first, second] = log.oscillators;
    assert.equal(first.type, 'square');
    assert.deepEqual(first.calls, [
      ['set', 660, 10],
      ['ramp', 990, 10.08],
    ]);
    assert.equal(first.startedAt, 10);
    assert.equal(first.stoppedAt, 10.08);
    assert.equal(second.type, 'triangle');
    assert.equal(second.startedAt, 10.08);
    assert.ok(Math.abs(second.stoppedAt - 10.2) < 1e-9);
    assert.deepEqual(log.gains[0].calls[0], ['set', 0.035, 10]);
    assert.deepEqual(log.gains[1].calls[0], ['set', 0.07, 10.08]);
    assert.equal(log.gains[0].connectedTo, log.context.destination);
    first.onended();
    assert.equal(first.disconnected, 1);
    assert.equal(log.gains[0].disconnected, 1);
  });
});

test('play stays silent when disabled, locked or called again within 25 ms', () => {
  const { FakeContext, log } = fakeAudioContext();
  withWindow({ AudioContext: FakeContext }, () => {
    const muted = new ArcadeAudio(false);
    muted.unlock();
    muted.play('coin');
    assert.equal(muted.context, null);
    assert.equal(log.oscillators.length, 0);

    const audio = new ArcadeAudio(true);
    audio.play('coin');
    assert.equal(log.oscillators.length, 0);
    audio.unlock();
    audio.play('coin');
    audio.play('hit');
    assert.equal(log.oscillators.length, 1);
    log.context.currentTime += 0.03;
    audio.play('hit', { wave: 'sawtooth', pitch: 2 });
    assert.equal(log.oscillators.length, 2);
    assert.equal(log.oscillators[1].type, 'sawtooth');
    assert.deepEqual(log.oscillators[1].calls[0], ['set', 240, 10.03]);

    audio.setEnabled(false);
    assert.equal(log.suspended, 1);
    log.context.currentTime += 1;
    audio.play('coin');
    assert.equal(log.oscillators.length, 2);
    audio.setEnabled(true);
    assert.equal(log.resumed, 1);
    audio.play('coin');
    assert.equal(log.oscillators.length, 3);
  });
});

test('the closing jingle is never dropped by the 25 ms throttle', () => {
  const { FakeContext, log } = fakeAudioContext();
  withWindow({ AudioContext: FakeContext }, () => {
    const audio = new ArcadeAudio(true);
    audio.unlock();
    audio.play('hit');
    audio.play('win');
    audio.play('lose');
    audio.play('hit');
    assert.equal(log.oscillators.length, 3);
  });
});

test('unlock tolerates a missing or failing audio engine and the webkit fallback', () => {
  withWindow({}, () => {
    const audio = new ArcadeAudio(true);
    audio.unlock();
    assert.equal(audio.context, null);
    audio.play('coin');
  });
  const { FakeContext, log } = fakeAudioContext('suspended');
  withWindow({ webkitAudioContext: FakeContext }, () => {
    const audio = new ArcadeAudio(true);
    audio.unlock();
    assert.equal(log.resumed, 1);
    new ArcadeAudio(false).setEnabled(false);
  });
});
