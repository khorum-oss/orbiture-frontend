/**
 * Pitch helpers: standard guitar tuning, string+fret → MIDI → frequency.
 */

/**
 * Standard 6-string guitar tuning as MIDI note numbers, low E to high e.
 * E2=40, A2=45, D3=50, G3=55, B3=59, E4=64.
 */
export const STANDARD_TUNING: readonly number[] = [40, 45, 50, 55, 59, 64];

/** Display labels for each string, low → high. */
export const STRING_LABELS: readonly string[] = ['E', 'A', 'D', 'G', 'B', 'e'];

export const NUM_STRINGS = STANDARD_TUNING.length;

/** Convert a (string index, fret) pair to a MIDI note number. */
export function stringFretToMidi(
	stringIdx: number,
	fret: number,
	tuning: readonly number[] = STANDARD_TUNING
): number {
	const open = tuning[stringIdx];
	if (open === undefined) {
		throw new RangeError(`Invalid string index: ${stringIdx}`);
	}
	return open + fret;
}

/** Convert a MIDI note number to its frequency in Hz (A4 = 440 Hz). */
export function midiToFreq(midi: number): number {
	return 440 * Math.pow(2, (midi - 69) / 12);
}
