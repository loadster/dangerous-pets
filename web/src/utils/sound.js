import { store } from '@/store';

let context = null;

/**
 * Tiny 8-bit sound effects made with the Web Audio API. Off by default; toggle them in the footer.
 */
function tone (notes, type = 'square') {
    if (!store.sound || typeof window === 'undefined' || !window.AudioContext) {
        return;
    }

    try {
        context = context || new window.AudioContext();

        let at = context.currentTime;

        for (const [frequency, duration] of notes) {
            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.type = type;
            oscillator.frequency.setValueAtTime(frequency, at);
            gain.gain.setValueAtTime(0.06, at);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
            oscillator.connect(gain).connect(context.destination);
            oscillator.start(at);
            oscillator.stop(at + duration);

            at += duration;
        }
    } catch (err) {
        // No sound is fine
    }
}

export const sounds = {
    add: () => tone([[660, 0.06], [880, 0.08]]),
    remove: () => tone([[440, 0.06], [330, 0.08]]),
    coin: () => tone([[988, 0.07], [1319, 0.25]]),
    purchase: () => tone([[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.25]]),
    error: () => tone([[196, 0.12], [147, 0.25]], 'sawtooth'),
    roar: () => tone([[110, 0.1], [98, 0.1], [82, 0.4]], 'sawtooth')
};
