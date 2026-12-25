import type { SoundPort } from '../core/ports';

const NOTES = [659.25, 783.99, 1046.5]; // E5, G5, C6
const NOTE_SECONDS = 0.22;

/** A short three-note chime, generated so that no audio file is needed. */
export const chime: SoundPort = {
  play() {
    const context = new AudioContext();
    NOTES.forEach((frequency, i) => {
      const begin = context.currentTime + i * NOTE_SECONDS;
      const end = begin + NOTE_SECONDS * 3;
      const volume = context.createGain();
      volume.gain.setValueAtTime(0.0001, begin);
      volume.gain.exponentialRampToValueAtTime(0.4, begin + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, end);
      volume.connect(context.destination);
      const tone = context.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(volume);
      tone.start(begin);
      tone.stop(end);
      // Frees the audio device after the last note.
      if (i === NOTES.length - 1) tone.onended = () => void context.close();
    });
  },
};
