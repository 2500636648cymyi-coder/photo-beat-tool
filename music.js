'use strict';

(function () {
  const hop = .01;
  const maxBytes = 24 * 1024 * 1024;
  const maxSeconds = 90;

  function estimate(buffer) {
    if (buffer.duration < 5) throw new Error('音乐至少需要 5 秒才能识别节拍。');
    const samples = buffer.getChannelData(0);
    const rate = buffer.sampleRate;
    const stride = Math.max(1, Math.floor(rate / 11025));
    const length = Math.min(maxSeconds, buffer.duration);
    const frames = Math.floor(length / hop);
    const onset = new Float32Array(frames);
    let slow = 0;
    let oldBass = 0;
    let oldBody = 0;
    for (let frame = 0; frame < frames; frame++) {
      const start = Math.floor(frame * hop * rate);
      const end = Math.floor((frame + 1) * hop * rate);
      let bass = 0;
      let body = 0;
      for (let sample = start; sample < end; sample += stride) {
        const value = samples[sample];
        slow += .09 * (value - slow);
        bass += slow * slow;
        body += (value - slow) * (value - slow);
      }
      bass = Math.log(1 + bass * 20);
      body = Math.log(1 + body * 15);
      onset[frame] = Math.max(0, bass - oldBass) + .65 * Math.max(0, body - oldBody);
      oldBass = bass;
      oldBody = body;
    }

    let energy = 0;
    for (const value of onset) energy += value * value;
    if (energy < .005) throw new Error('没有找到清晰的节拍，试试鼓点更明显的音乐。');

    function correlation(lag) {
      let sum = 0;
      for (let i = lag; i < frames; i++) sum += onset[i] * onset[i - lag];
      return sum / energy;
    }

    const scores = [];
    let best = { period: 50, score: 0 };
    for (let lag = 31; lag <= 103; lag++) {
      scores[lag] = correlation(lag) + .55 * correlation(lag * 2) + .22 * correlation(lag * 3);
      if (lag < 33 || lag > 97) continue;
      const weighted = scores[lag] * (1 - .14 * Math.abs(Math.log(lag / 53)));
      if (weighted > best.score) best = { period: lag, score: weighted };
    }
    if (best.score < .085) throw new Error('节拍不够稳定。可以换一段音乐，或用内置节拍。');

    // An alternating kick and snare can make the two-beat lag score higher.
    const half = best.period / 2;
    const shorterLow = scores[Math.floor(half)];
    const shorterHigh = scores[Math.ceil(half)];
    if (half >= 33 && Math.min(shorterLow, shorterHigh) >= scores[best.period] * .26) {
      best.period = shorterHigh > shorterLow ? Math.ceil(half) : Math.floor(half);
    }

    const center = scores[best.period];
    const left = scores[best.period - 1];
    const right = scores[best.period + 1];
    const divisor = left - 2 * center + right;
    const fraction = divisor < 0 ? Math.max(-.5, Math.min(.5, (left - right) / (2 * divisor))) : 0;
    const period = best.period + fraction;
    const phase = new Float32Array(best.period);
    for (let i = 0; i < frames; i++) {
      const bin = Math.floor(i % period);
      if (bin < phase.length) phase[bin] += onset[i];
    }
    let phaseIndex = 0;
    let phaseScore = -1;
    for (let i = 0; i < phase.length; i++) {
      const score = phase[i] + .55 * (phase[(i + 1) % phase.length] + phase[(i + phase.length - 1) % phase.length]);
      if (score > phaseScore) { phaseScore = score; phaseIndex = i; }
    }

    const pulse = [];
    const weights = [];
    for (let guess = phaseIndex; guess < frames - 4; guess += period) {
      const frame = Math.round(guess);
      let peak = frame;
      for (let i = Math.max(0, frame - 5); i < Math.min(frames, frame + 6); i++) {
        if (onset[i] > onset[peak]) peak = i;
      }
      pulse.push(peak * hop);
      weights.push(onset[peak]);
    }
    const maxWeight = weights.reduce((max, n) => Math.max(max, n), 0);
    let first = weights.findIndex(value => value >= maxWeight * .18);
    if (first < 0) first = 0;
    if (first + 5 < pulse.length) {
      const accents = [0, 0];
      for (let i = first; i < Math.min(first + 24, pulse.length); i++) accents[(i - first) % 2] += weights[i];
      if (accents[1] > accents[0] * 1.15 && weights[first + 1] > maxWeight * .18) first++;
    }
    const beats = pulse.slice(first);
    if (beats.length < 5) throw new Error('有效节拍太短，请换一段音乐。');
    if (beats.length % 2 === 0) beats.pop();
    // Keep subdivision hits near eighth- and sixteenth-note targets. A missing hit
    // keeps its musical subdivision instead of pulling the edit to unrelated noise.
    const hits = beats.slice(0, -1).map((start, index) => {
      const duration = beats[index + 1] - start;
      return [.25, .50, .75].map(subdivision => {
        const predicted = start + duration * subdivision;
        const radius = Math.min(.055, duration * .12);
        const low = Math.max(0, Math.ceil((predicted - radius) / hop));
        const high = Math.min(onset.length - 1, Math.floor((predicted + radius) / hop));
        let strongest = low;
        for (let i = low + 1; i <= high; i++) {
          if (onset[i] > onset[strongest]) strongest = i;
        }
        return low <= high && onset[strongest] > maxWeight * .075
          ? (strongest * hop - start) / duration : subdivision;
      });
    });
    return { buffer, beats, hits, bpm: Math.round(60 / (period * hop)) };
  }

  function drumOnsets(buffer) {
    const channel = buffer.getChannelData(0);
    const stride = Math.max(1, Math.floor(buffer.sampleRate / 11025));
    const rate = buffer.sampleRate / stride;
    const frames = Math.floor(Math.min(maxSeconds, buffer.duration) / hop);
    const low = new Float32Array(frames);
    const mid = new Float32Array(frames);
    const lowPass = frequency => 1 - Math.exp(-2 * Math.PI * frequency / rate);
    const a35 = lowPass(35);
    const a150 = lowPass(150);
    const a180 = lowPass(180);
    const a1800 = lowPass(1800);
    let dc = 0;
    let bass = 0;
    let midFloor = 0;
    let midCeiling = 0;
    for (let frame = 0; frame < frames; frame++) {
      let lowEnergy = 0;
      let midEnergy = 0;
      const begin = Math.floor(frame * hop * rate);
      const end = Math.floor((frame + 1) * hop * rate);
      for (let i = begin; i < end; i++) {
        const sample = channel[i * stride];
        dc += a35 * (sample - dc);
        bass += a150 * (sample - dc - bass);
        midFloor += a180 * (sample - midFloor);
        midCeiling += a1800 * (sample - midCeiling);
        lowEnergy += bass * bass;
        midEnergy += (midCeiling - midFloor) * (midCeiling - midFloor);
      }
      low[frame] = Math.sqrt(lowEnergy / (end - begin));
      mid[frame] = Math.sqrt(midEnergy / (end - begin));
    }

    function peaks(envelope, separation, percentile) {
      const flux = envelope.map((value, i) => {
        if (i < 3) return 0;
        const previous = (envelope[i - 1] + envelope[i - 2] + envelope[i - 3]) / 3;
        return Math.max(0, value - previous);
      });
      const ranked = Array.from(flux).sort((a, b) => a - b);
      const threshold = ranked[Math.floor(ranked.length * percentile)];
      const ceiling = ranked[Math.floor(ranked.length * .995)];
      const result = [];
      for (let i = 3; i < flux.length - 1; i++) {
        if (flux[i] < threshold || flux[i] < flux[i - 1] || flux[i] <= flux[i + 1]) continue;
        const strength = Math.min(1, flux[i] / Math.max(.00001, ceiling));
        const time = i * hop;
        const previous = result[result.length - 1];
        if (!previous || time - previous.time >= separation) result.push({ time, strength });
        else if (strength > previous.strength) result[result.length - 1] = { time, strength };
      }
      return result;
    }
    return { bass: peaks(low, .11, .91), mid: peaks(mid, .10, .80) };
  }

  function drumEdit(track, targets, singleBass, useFullClip) {
    const { bass, mid } = drumOnsets(track.buffer);
    const beats = track.beats;
    const cuts = [];
    const start = useFullClip ? 0 : beats[0];
    const loopEnd = useFullClip ? track.buffer.duration : beats[beats.length - 1];
    const beatSpan = targets ? 0 : Math.max(1, Math.round(track.bpm / 30) / 2);
    const cueCount = targets ? targets.length : Math.ceil((beats.length - 2) / beatSpan);
    for (let i = 0; i < cueCount; i++) {
      let target;
      if (targets) {
        target = targets[i];
      } else {
        const position = i * beatSpan + 1;
        const index = Math.floor(position);
        target = beats[index] + (beats[index + 1] - beats[index]) * (position - index);
      }
      const gap = targets ? .31 : .38;
      const earliest = cuts.length ? cuts[cuts.length - 1] + gap : Math.max(0, target - .25);
      const window = targets ? .20 : .38;
      let best = null;
      let score = -Infinity;
      for (const event of mid) {
        const distance = Math.abs(event.time - target);
        if (event.time < earliest || event.time >= loopEnd - .12 || distance > window) continue;
        const quality = event.strength - distance * 1.7;
        if (quality > score) { best = event; score = quality; }
      }
      if (!best) best = mid.find(event => event.time >= earliest &&
        event.time <= target + .66 && event.time < loopEnd - .12);
      if (!best) {
        if (!targets) continue;
        throw new Error('试听片段里没有足够清晰的中频鼓点。');
      }
      cuts.push(best.time);
    }

    if (!cuts.length) throw new Error('音频里没有找到清晰的鼓点。');
    const motions = cuts.map((cut, index) => {
      const boundary = cuts[index + 1] || Math.min(loopEnd - .02, cut + .74);
      const hits = bass.filter(event => event.time >= cut + (singleBass ? .12 : -.026) &&
        event.time < boundary - .035);
      const motion = [{ time: cut, progress: .19, kind: 'mid' }];
      if (!hits.length) return motion;
      const strongest = hits.reduce((best, hit) => hit.strength > best.strength ? hit : best);
      if (singleBass) {
        motion.push({ time: strongest.time, progress: 1, kind: 'strong-bass' });
        return motion;
      }
      const selected = hits.filter(hit => hit.strength >= .49 || hit === strongest)
        .sort((a, b) => b.strength - a.strength).slice(0, 3).sort((a, b) => a.time - b.time);
      const weight = hit => hit === strongest ? 3.6 : .6 + .5 * hit.strength;
      const sum = selected.reduce((total, hit) => total + weight(hit), 0);
      let progress = .19;
      for (const hit of selected) {
        progress = Math.min(1, progress + .81 * weight(hit) / sum);
        motion.push({ time: Math.max(cut, hit.time), progress, kind: hit === strongest ? 'strong-bass' : 'bass' });
      }
      return motion;
    });
    return {
      cuts, motions, start, tail: .72,
      loop: loopEnd - start
    };
  }

  function arrayFromBlob(blob) {
    if (blob.size > maxBytes) throw new Error('音乐文件超过 24 MB，请选较短的片段。');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener('load', () => resolve(reader.result), { once: true });
      reader.addEventListener('error', reject, { once: true });
      reader.readAsArrayBuffer(blob);
    });
  }

  window.beatMusic = { estimate, drumEdit, arrayFromBlob };
})();
