import { api } from '../api';

export const DEFAULT_FX = {
  preset: 'flat',
  speed: 1.0,
  preservePitch: true,
  bass: 0,      // dB (-12 to +15)
  mid: 0,       // dB (-12 to +12)
  treble: 0,    // dB (-12 to +12)
  echo: 0,      // 0 to 0.75
  reverb: 0,    // 0 to 0.85
};

export const FX_PRESETS = [
  {
    id: 'flat',
    label: 'Flat',
    values: { speed: 1.0, preservePitch: true, bass: 0, mid: 0, treble: 0, echo: 0, reverb: 0 },
  },
  {
    id: 'bass',
    label: 'Bass Boost',
    values: { speed: 1.0, preservePitch: true, bass: 10, mid: 1, treble: 2, echo: 0, reverb: 0.08 },
  },
  {
    id: 'slowed',
    label: 'Slowed + Reverb',
    values: { speed: 0.85, preservePitch: false, bass: 4, mid: -1, treble: -1, echo: 0.12, reverb: 0.55 },
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    values: { speed: 1.25, preservePitch: false, bass: 2, mid: 1, treble: 4, echo: 0, reverb: 0.08 },
  },
  {
    id: 'echo',
    label: 'Concert Echo',
    values: { speed: 1.0, preservePitch: true, bass: 3, mid: 0, treble: 2, echo: 0.38, reverb: 0.48 },
  },
  {
    id: 'vocal',
    label: 'Vocal Clarity',
    values: { speed: 1.0, preservePitch: true, bass: -2, mid: 5, treble: 4, echo: 0, reverb: 0.05 },
  },
];

export function createReverbImpulse(ctx, duration = 2.6, decay = 2.8) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

function encodeAudioBufferToWav(buffer) {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) channels.push(buffer.getChannelData(ch));

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      let sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Fetches track audio, applies the exact active EQ/Echo/Reverb/Speed settings
 * via OfflineAudioContext, encodes to MP4 with cover art on the backend, and downloads it.
 */
export async function exportTrackWithFx(track, fx, onProgress) {
  onProgress?.({ percent: 5, label: 'Preparing audio stream' });

  // Ensure stream is resolved first
  await api.streamInfo(track.video_id).catch(() => {});

  const resp = await fetch(api.streamUrl(track.video_id));
  if (!resp.ok) throw new Error('Failed to fetch audio stream');

  const totalBytes = parseInt(resp.headers.get('content-length') || '0', 10);
  const reader = resp.body?.getReader();
  let chunks = [];
  let loaded = 0;

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      if (totalBytes > 0) {
        const pct = Math.min(45, 5 + Math.round((loaded / totalBytes) * 40));
        onProgress?.({ percent: pct, label: 'Fetching audio' });
      }
    }
  } else {
    const buf = await resp.arrayBuffer();
    chunks = [new Uint8Array(buf)];
  }

  const merged = new Uint8Array(chunks.reduce((acc, c) => acc + c.length, 0));
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  onProgress?.({ percent: 52, label: 'Decoding audio' });
  const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await tempCtx.decodeAudioData(merged.buffer.slice(0));
  await tempCtx.close();

  const speed = Math.max(0.5, Math.min(2.0, fx.speed || 1.0));
  const tailSeconds = fx.reverb > 0 || fx.echo > 0 ? 2.5 : 0.2;
  const outDuration = decoded.duration / speed + tailSeconds;
  const sampleRate = decoded.sampleRate;
  const offlineCtx = new OfflineAudioContext(
    Math.min(2, decoded.numberOfChannels),
    Math.ceil(outDuration * sampleRate),
    sampleRate
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = speed;

  // 3-band EQ
  const bass = offlineCtx.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 110;
  bass.gain.value = fx.bass || 0;

  const mid = offlineCtx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1000;
  mid.Q.value = 1.0;
  mid.gain.value = fx.mid || 0;

  const treble = offlineCtx.createBiquadFilter();
  treble.type = 'highshelf';
  treble.frequency.value = 4500;
  treble.gain.value = fx.treble || 0;

  // Dry path
  const dryGain = offlineCtx.createGain();
  dryGain.gain.value = Math.max(0.45, 1 - (fx.reverb || 0) * 0.35);

  // Echo (Delay + Feedback)
  const delay = offlineCtx.createDelay(1.0);
  delay.delayTime.value = 0.28;
  const echoFeedback = offlineCtx.createGain();
  echoFeedback.gain.value = 0.38;
  const echoWet = offlineCtx.createGain();
  echoWet.gain.value = fx.echo || 0;

  // Reverb
  const convolver = offlineCtx.createConvolver();
  convolver.buffer = createReverbImpulse(offlineCtx, 2.6, 2.8);
  const reverbWet = offlineCtx.createGain();
  reverbWet.gain.value = fx.reverb || 0;

  // Limiter / Compressor so Bass Boost doesn't clip
  const compressor = offlineCtx.createDynamicsCompressor();
  compressor.threshold.value = -3;
  compressor.ratio.value = 6;

  source.connect(bass);
  bass.connect(mid);
  mid.connect(treble);

  treble.connect(dryGain);
  dryGain.connect(compressor);

  if ((fx.echo || 0) > 0.01) {
    treble.connect(delay);
    delay.connect(echoFeedback);
    echoFeedback.connect(delay);
    delay.connect(echoWet);
    echoWet.connect(compressor);
  }

  if ((fx.reverb || 0) > 0.01) {
    treble.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(compressor);
  }

  compressor.connect(offlineCtx.destination);
  source.start(0);

  onProgress?.({ percent: 68, label: 'Rendering EQ, Echo & Reverb' });
  const renderedBuffer = await offlineCtx.startRendering();

  onProgress?.({ percent: 84, label: 'Encoding MP4 with cover art' });
  const wavBlob = encodeAudioBufferToWav(renderedBuffer);

  const form = new FormData();
  form.append('audio', wavBlob, 'rendered.wav');
  form.append('title', track.title || 'Track');
  form.append('artist', track.artist || 'Artist');
  form.append('thumbnail', track.thumbnail || '');

  const mp4Resp = await fetch('/api/export-fx-mp4', {
    method: 'POST',
    body: form,
  });

  if (!mp4Resp.ok) {
    throw new Error('Failed to encode FX MP4');
  }

  const mp4Blob = await mp4Resp.blob();
  onProgress?.({ percent: 100, label: 'Done' });

  const url = URL.createObjectURL(mp4Blob);
  const a = document.createElement('a');
  const safeName = `${track.artist || 'Artist'} - ${track.title || 'Track'} (FX).mp4`.replace(
    /[<>:"/\\|?*]/g,
    ''
  );
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
