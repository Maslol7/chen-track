(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // src/bp/tf-shim.js
  var require_tf_shim = __commonJS({
    "src/bp/tf-shim.js"(exports, module) {
      module.exports = window.tf;
    }
  });

  // src/bp/entry.js
  var tf2 = __toESM(require_tf_shim());

  // node_modules/@spotify/basic-pitch/esm/inference.js
  var tf = __toESM(require_tf_shim());
  var OUTPUT_TO_TENSOR_NAME = {
    contours: "Identity",
    onsets: "Identity_2",
    frames: "Identity_1"
  };
  var NUM_CHANNELS = 1;
  var AUDIO_SAMPLE_RATE = 22050;
  var FFT_HOP = 256;
  var ANNOTATIONS_FPS = Math.floor(AUDIO_SAMPLE_RATE / FFT_HOP);
  var AUDIO_WINDOW_LENGTH_SECONDS = 2;
  var AUDIO_N_SAMPLES = AUDIO_SAMPLE_RATE * AUDIO_WINDOW_LENGTH_SECONDS - FFT_HOP;
  var N_OVERLAPPING_FRAMES = 30;
  var N_OVERLAP_OVER_2 = Math.floor(N_OVERLAPPING_FRAMES / 2);
  var OVERLAP_LENGTH_FRAMES = N_OVERLAPPING_FRAMES * FFT_HOP;
  var HOP_SIZE = AUDIO_N_SAMPLES - OVERLAP_LENGTH_FRAMES;
  var BasicPitch = class {
    constructor(modelOrModelPath) {
      if (OVERLAP_LENGTH_FRAMES % 2 !== 0) {
        throw new Error(`OVERLAP_LENGTH_FRAMES is not divisible by 2! Is ${OVERLAP_LENGTH_FRAMES}`);
      }
      this.model = typeof modelOrModelPath === "string" ? tf.loadGraphModel(modelOrModelPath) : modelOrModelPath;
    }
    adjustNoteStart(notes, offsetSeconds) {
      return notes.map((note) => ({
        startTimeSeconds: note.startTimeSeconds + offsetSeconds,
        durationSeconds: note.durationSeconds,
        pitch_midi: note.pitchMidi,
        amplitude: note.amplitude,
        pitchBends: note.pitchBends
      }));
    }
    async evaluateSingleFrame(reshapedInput, batchNumber) {
      const model = await this.model;
      const singleBatch = tf.slice(reshapedInput, batchNumber, 1);
      const results = model.execute(singleBatch, [
        OUTPUT_TO_TENSOR_NAME.frames,
        OUTPUT_TO_TENSOR_NAME.onsets,
        OUTPUT_TO_TENSOR_NAME.contours
      ]);
      return [results[0], results[1], results[2]];
    }
    async prepareData(singleChannelAudioData) {
      const wavSamples = tf.concat1d([
        tf.zeros([Math.floor(OVERLAP_LENGTH_FRAMES / 2)], "float32"),
        tf.tensor(singleChannelAudioData)
      ]);
      return [
        tf.expandDims(tf.signal.frame(wavSamples, AUDIO_N_SAMPLES, HOP_SIZE, true, 0), -1),
        singleChannelAudioData.length
      ];
    }
    unwrapOutput(result) {
      let rawOutput = result;
      rawOutput = result.slice([0, N_OVERLAP_OVER_2, 0], [-1, result.shape[1] - 2 * N_OVERLAP_OVER_2, -1]);
      const outputShape = rawOutput.shape;
      return rawOutput.reshape([outputShape[0] * outputShape[1], outputShape[2]]);
    }
    async evaluateModel(resampledBuffer, onComplete, percentCallback) {
      let singleChannelAudioData;
      if (resampledBuffer instanceof Float32Array) {
        singleChannelAudioData = resampledBuffer;
      } else {
        if (resampledBuffer.sampleRate !== AUDIO_SAMPLE_RATE) {
          throw new Error(`Input audio buffer is not at correct sample rate! Is ${resampledBuffer.sampleRate}. Should be ${AUDIO_SAMPLE_RATE}`);
        }
        if (resampledBuffer.numberOfChannels !== NUM_CHANNELS) {
          throw new Error(`Input audio buffer is not mono! Number of channels is ${resampledBuffer.numberOfChannels}. Should be ${NUM_CHANNELS}`);
        }
        singleChannelAudioData = resampledBuffer.getChannelData(0);
      }
      const [reshapedInput, audioOriginalLength] = await this.prepareData(singleChannelAudioData);
      const nOutputFramesOriginal = Math.floor(audioOriginalLength * (ANNOTATIONS_FPS / AUDIO_SAMPLE_RATE));
      let calculatedFrames = 0;
      for (let i = 0; i < reshapedInput.shape[0]; ++i) {
        percentCallback(i / reshapedInput.shape[0]);
        const [resultingFrames, resultingOnsets, resultingContours] = await this.evaluateSingleFrame(reshapedInput, i);
        let unwrappedResultingFrames = this.unwrapOutput(resultingFrames);
        let unwrappedResultingOnsets = this.unwrapOutput(resultingOnsets);
        let unwrappedResultingContours = this.unwrapOutput(resultingContours);
        const calculatedFramesTmp = unwrappedResultingFrames.shape[0];
        if (calculatedFrames >= nOutputFramesOriginal) {
          continue;
        }
        if (calculatedFramesTmp + calculatedFrames >= nOutputFramesOriginal) {
          const framesToOutput = nOutputFramesOriginal - calculatedFrames;
          unwrappedResultingFrames = unwrappedResultingFrames.slice([0, 0], [framesToOutput, -1]);
          unwrappedResultingOnsets = unwrappedResultingOnsets.slice([0, 0], [framesToOutput, -1]);
          unwrappedResultingContours = unwrappedResultingContours.slice([0, 0], [framesToOutput, -1]);
        }
        calculatedFrames += calculatedFramesTmp;
        onComplete(await unwrappedResultingFrames.array(), await unwrappedResultingOnsets.array(), await unwrappedResultingContours.array());
      }
      percentCallback(1);
    }
  };

  // node_modules/@spotify/basic-pitch/esm/toMidi.js
  var MIDI_OFFSET = 21;
  var AUDIO_SAMPLE_RATE2 = 22050;
  var AUDIO_WINDOW_LENGTH = 2;
  var FFT_HOP2 = 256;
  var ANNOTATIONS_FPS2 = Math.floor(AUDIO_SAMPLE_RATE2 / FFT_HOP2);
  var ANNOT_N_FRAMES = ANNOTATIONS_FPS2 * AUDIO_WINDOW_LENGTH;
  var AUDIO_N_SAMPLES2 = AUDIO_SAMPLE_RATE2 * AUDIO_WINDOW_LENGTH - FFT_HOP2;
  var WINDOW_OFFSET = FFT_HOP2 / AUDIO_SAMPLE_RATE2 * (ANNOT_N_FRAMES - AUDIO_N_SAMPLES2 / FFT_HOP2) + 18e-4;
  var MAX_FREQ_IDX = 87;
  var CONTOURS_BINS_PER_SEMITONE = 3;
  var ANNOTATIONS_N_SEMITONES = 88;
  var N_FREQ_BINS_CONTOURS = ANNOTATIONS_N_SEMITONES * CONTOURS_BINS_PER_SEMITONE;
  var hzToMidi = (hz) => 12 * (Math.log2(hz) - Math.log2(440)) + 69;
  var modelFrameToTime = (frame) => frame * FFT_HOP2 / AUDIO_SAMPLE_RATE2 - WINDOW_OFFSET * Math.floor(frame / ANNOT_N_FRAMES);
  function argMax(arr) {
    return arr.length === 0 ? null : arr.reduce((maxIndex, currentValue, index) => arr[maxIndex] > currentValue ? maxIndex : index, -1);
  }
  function whereGreaterThanAxis1(arr2d, threshold) {
    const outputX = [];
    const outputY = [];
    for (let i = 0; i < arr2d.length; i++) {
      for (let j = 0; j < arr2d[i].length; j++) {
        if (arr2d[i][j] > threshold) {
          outputX.push(i);
          outputY.push(j);
        }
      }
    }
    return [outputX, outputY];
  }
  function meanStdDev(array) {
    const [sum, sumSquared, count] = array.reduce((prev, row) => {
      const [rowSum, rowSumsSquared, rowCount] = row.reduce((p, value) => [p[0] + value, p[1] + value * value, p[2] + 1], [0, 0, 0]);
      return [prev[0] + rowSum, prev[1] + rowSumsSquared, prev[2] + rowCount];
    }, [0, 0, 0]);
    const mean = sum / count;
    const std = Math.sqrt(1 / (count - 1) * (sumSquared - sum * sum / count));
    return [mean, std];
  }
  function globalMax(array) {
    return array.reduce((prev, row) => Math.max(prev, ...row), 0);
  }
  function min3dForAxis0(array) {
    const minArray = array[0].map((v) => v.slice());
    for (let x = 1; x < array.length; ++x) {
      for (let y = 0; y < array[0].length; ++y) {
        for (let z = 0; z < array[0][0].length; ++z) {
          minArray[y][z] = Math.min(minArray[y][z], array[x][y][z]);
        }
      }
    }
    return minArray;
  }
  function argRelMax(array, order = 1) {
    const result = [];
    for (let col = 0; col < array[0].length; ++col) {
      for (let row = 0; row < array.length; ++row) {
        let isRelMax = true;
        for (let comparisonRow = Math.max(0, row - order); isRelMax && comparisonRow <= Math.min(array.length - 1, row + order); ++comparisonRow) {
          if (comparisonRow !== row) {
            isRelMax = isRelMax && array[row][col] > array[comparisonRow][col];
          }
        }
        if (isRelMax) {
          result.push([row, col]);
        }
      }
    }
    return result;
  }
  function max3dForAxis0(array) {
    const maxArray = array[0].map((v) => v.slice());
    for (let x = 1; x < array.length; ++x) {
      for (let y = 0; y < array[0].length; ++y) {
        for (let z = 0; z < array[0][0].length; ++z) {
          maxArray[y][z] = Math.max(maxArray[y][z], array[x][y][z]);
        }
      }
    }
    return maxArray;
  }
  function isNotNull(t) {
    return t !== null;
  }
  function constrainFrequency(onsets, frames, maxFreq, minFreq) {
    if (maxFreq) {
      const maxFreqIdx = hzToMidi(maxFreq) - MIDI_OFFSET;
      for (let i = 0; i < onsets.length; i++) {
        onsets[i].fill(0, maxFreqIdx);
      }
      for (let i = 0; i < frames.length; i++) {
        frames[i].fill(0, maxFreqIdx);
      }
    }
    if (minFreq) {
      const minFreqIdx = hzToMidi(minFreq) - MIDI_OFFSET;
      for (let i = 0; i < onsets.length; i++) {
        onsets[i].fill(0, 0, minFreqIdx);
      }
      for (let i = 0; i < frames.length; i++) {
        frames[i].fill(0, 0, minFreqIdx);
      }
    }
  }
  function getInferredOnsets(onsets, frames, nDiff = 2) {
    const diffs = Array.from(Array(nDiff).keys()).map((n) => n + 1).map((n) => {
      const framesAppended = Array(n).fill(Array(frames[0].length).fill(0)).concat(frames);
      const nPlus = framesAppended.slice(n);
      const minusN = framesAppended.slice(0, -n);
      if (nPlus.length !== minusN.length) {
        throw new Error(`nPlus length !== minusN length: ${nPlus.length} !== ${minusN.length}`);
      }
      return nPlus.map((row, r) => row.map((v, c) => v - minusN[r][c]));
    });
    let frameDiff = min3dForAxis0(diffs);
    frameDiff = frameDiff.map((row) => row.map((v) => Math.max(v, 0)));
    frameDiff = frameDiff.map((row, r) => r < nDiff ? row.fill(0) : row);
    const onsetMax = globalMax(onsets);
    const frameDiffMax = globalMax(frameDiff);
    frameDiff = frameDiff.map((row) => row.map((v) => onsetMax * v / frameDiffMax));
    return max3dForAxis0([onsets, frameDiff]);
  }
  function outputToNotesPoly(frames, onsets, onsetThresh = 0.5, frameThresh = 0.3, minNoteLen = 5, inferOnsets = true, maxFreq = null, minFreq = null, melodiaTrick = true, energyTolerance = 11) {
    let inferredFrameThresh = frameThresh;
    if (inferredFrameThresh === null) {
      const [mean, std] = meanStdDev(frames);
      inferredFrameThresh = mean + std;
    }
    const nFrames = frames.length;
    constrainFrequency(onsets, frames, maxFreq, minFreq);
    let inferredOnsets = onsets;
    if (inferOnsets) {
      inferredOnsets = getInferredOnsets(onsets, frames);
    }
    const peakThresholdMatrix = inferredOnsets.map((o) => o.map(() => 0));
    argRelMax(inferredOnsets).forEach(([row, col]) => {
      peakThresholdMatrix[row][col] = inferredOnsets[row][col];
    });
    const [noteStarts, freqIdxs] = whereGreaterThanAxis1(peakThresholdMatrix, onsetThresh);
    noteStarts.reverse();
    freqIdxs.reverse();
    const remainingEnergy = frames.map((frame) => frame.slice());
    const noteEvents = noteStarts.map((noteStartIdx, idx) => {
      const freqIdx = freqIdxs[idx];
      if (noteStartIdx >= nFrames - 1) {
        return null;
      }
      let i = noteStartIdx + 1;
      let k = 0;
      while (i < nFrames - 1 && k < energyTolerance) {
        if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
          k += 1;
        } else {
          k = 0;
        }
        i += 1;
      }
      i -= k;
      if (i - noteStartIdx <= minNoteLen) {
        return null;
      }
      for (let j = noteStartIdx; j < i; ++j) {
        remainingEnergy[j][freqIdx] = 0;
        if (freqIdx < MAX_FREQ_IDX) {
          remainingEnergy[j][freqIdx + 1] = 0;
        }
        if (freqIdx > 0) {
          remainingEnergy[j][freqIdx - 1] = 0;
        }
      }
      const amplitude = frames.slice(noteStartIdx, i).reduce((prev, row) => prev + row[freqIdx], 0) / (i - noteStartIdx);
      return {
        startFrame: noteStartIdx,
        durationFrames: i - noteStartIdx,
        pitchMidi: freqIdx + MIDI_OFFSET,
        amplitude
      };
    }).filter(isNotNull);
    if (melodiaTrick === true) {
      while (globalMax(remainingEnergy) > inferredFrameThresh) {
        const [iMid, freqIdx] = remainingEnergy.reduce((prevCoord, currRow, rowIdx) => {
          const colMaxIdx = argMax(currRow);
          return currRow[colMaxIdx] > remainingEnergy[prevCoord[0]][prevCoord[1]] ? [rowIdx, colMaxIdx] : prevCoord;
        }, [0, 0]);
        remainingEnergy[iMid][freqIdx] = 0;
        let i = iMid + 1;
        let k = 0;
        while (i < nFrames - 1 && k < energyTolerance) {
          if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
            k += 1;
          } else {
            k = 0;
          }
          remainingEnergy[i][freqIdx] = 0;
          if (freqIdx < MAX_FREQ_IDX) {
            remainingEnergy[i][freqIdx + 1] = 0;
          }
          if (freqIdx > 0) {
            remainingEnergy[i][freqIdx - 1] = 0;
          }
          i += 1;
        }
        const iEnd = i - 1 - k;
        i = iMid - 1;
        k = 0;
        while (i > 0 && k < energyTolerance) {
          if (remainingEnergy[i][freqIdx] < inferredFrameThresh) {
            k += 1;
          } else {
            k = 0;
          }
          remainingEnergy[i][freqIdx] = 0;
          if (freqIdx < MAX_FREQ_IDX) {
            remainingEnergy[i][freqIdx + 1] = 0;
          }
          if (freqIdx > 0) {
            remainingEnergy[i][freqIdx - 1] = 0;
          }
          i -= 1;
        }
        const iStart = i + 1 + k;
        if (iStart < 0) {
          throw new Error(`iStart is not positive! value: ${iStart}`);
        }
        if (iEnd >= nFrames) {
          throw new Error(`iEnd is past end of times. (iEnd, times.length): (${iEnd}, ${nFrames})`);
        }
        const amplitude = frames.slice(iStart, iEnd).reduce((sum, row) => sum + row[freqIdx], 0) / (iEnd - iStart);
        if (iEnd - iStart <= minNoteLen) {
          continue;
        }
        noteEvents.push({
          startFrame: iStart,
          durationFrames: iEnd - iStart,
          pitchMidi: freqIdx + MIDI_OFFSET,
          amplitude
        });
      }
    }
    return noteEvents;
  }
  var noteFramesToTime = (notes) => notes.map((note) => {
    return {
      pitchMidi: note.pitchMidi,
      amplitude: note.amplitude,
      pitchBends: note.pitchBends,
      startTimeSeconds: modelFrameToTime(note.startFrame),
      durationSeconds: modelFrameToTime(note.startFrame + note.durationFrames) - modelFrameToTime(note.startFrame)
    };
  });

  // src/bp/entry.js
  var bp = null;
  function b64ToBuffer(s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  async function getBP() {
    if (bp) return bp;
    try {
      await tf2.ready();
    } catch (e) {
    }
    const M = window.BP_MODEL, specs = [];
    for (const g of M.json.weightsManifest) for (const w of g.weights) specs.push(w);
    const handler = tf2.io.fromMemory({
      modelTopology: M.json.modelTopology,
      weightSpecs: specs,
      weightData: b64ToBuffer(M.weights),
      format: M.json.format,
      generatedBy: M.json.generatedBy,
      convertedBy: M.json.convertedBy
    });
    bp = new BasicPitch(tf2.loadGraphModel(handler));
    await bp.model;
    return bp;
  }
  async function transcribe(pcm, onProgress, opts) {
    const o = Object.assign({ onset: 0.5, frame: 0.3, minLen: 7 }, opts || {});
    const b = await getBP();
    const frames = [], onsets = [];
    tf2.engine().startScope();
    try {
      await b.evaluateModel(pcm, (f, on) => {
        for (const r of f) frames.push(r);
        for (const r of on) onsets.push(r);
      }, (p) => {
        if (onProgress) onProgress(p);
      });
    } finally {
      tf2.engine().endScope();
    }
    const ev = noteFramesToTime(outputToNotesPoly(frames, onsets, o.onset, o.frame, o.minLen, true, null, null, true));
    return ev.map((n) => ({ t: n.startTimeSeconds, d: n.durationSeconds, p: n.pitchMidi, a: n.amplitude })).sort((x, y) => x.t - y.t || x.p - y.p);
  }
  window.BPLib = { transcribe, backend: () => tf2.getBackend() };
})();
