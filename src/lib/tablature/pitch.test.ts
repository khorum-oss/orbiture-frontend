import { describe, it, expect } from 'vitest';
import { STANDARD_TUNING, midiToFreq, stringFretToMidi } from './pitch';

describe('pitch helpers', () => {
	it('exposes standard EADGBE tuning as MIDI numbers', () => {
		expect(STANDARD_TUNING).toEqual([40, 45, 50, 55, 59, 64]);
	});

	describe('stringFretToMidi', () => {
		it('returns the open-string MIDI when fret is 0', () => {
			expect(stringFretToMidi(0, 0)).toBe(40); // low E
			expect(stringFretToMidi(5, 0)).toBe(64); // high e
		});

		it('adds the fret number to the open string', () => {
			// 5th fret of low E (string 0) = A2 = MIDI 45
			expect(stringFretToMidi(0, 5)).toBe(45);
			// 12th fret of any string is one octave up
			expect(stringFretToMidi(2, 12)).toBe(50 + 12);
		});

		it('throws on an invalid string index', () => {
			expect(() => stringFretToMidi(6, 0)).toThrow();
		});
	});

	describe('midiToFreq', () => {
		it('returns 440 Hz for A4 (MIDI 69)', () => {
			expect(midiToFreq(69)).toBeCloseTo(440, 5);
		});

		it('returns ~82.41 Hz for low E (MIDI 40)', () => {
			expect(midiToFreq(40)).toBeCloseTo(82.41, 1);
		});

		it('doubles when going up an octave', () => {
			const a3 = midiToFreq(57);
			const a4 = midiToFreq(69);
			expect(a4 / a3).toBeCloseTo(2, 5);
		});
	});
});
