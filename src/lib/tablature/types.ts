/**
 * Core tablature domain types.
 *
 * The model is intentionally flat for v1: a `Piece` has a list of `Track`s,
 * each track has a flat list of `Beat`s. Measure boundaries are derived at
 * render time from the piece's time signature plus accumulated beat
 * durations, so we don't have to juggle a nested measure structure while the
 * model is still in flux.
 */

/** Beat duration as a denominator: '1' = whole, '4' = quarter, '16' = sixteenth. */
export type BeatDuration = '1' | '2' | '4' | '8' | '16';

export const BEAT_DURATIONS: readonly BeatDuration[] = ['1', '2', '4', '8', '16'] as const;

/** A single fretted note on a single string within a beat. */
export interface Note {
	/** 0 = lowest string (low E), 5 = highest string (high e) */
	string: number;
	/** Fret number, 0 = open string */
	fret: number;
}

export interface Beat {
	id: string;
	duration: BeatDuration;
	notes: Note[];
}

export interface Track {
	id: string;
	/** MIDI note number for each open string, low → high. */
	tuning: number[];
	beats: Beat[];
}

export interface TimeSignature {
	num: number;
	den: number;
}

export interface Piece {
	id: string;
	title: string;
	bpm: number;
	timeSig: TimeSignature;
	tracks: Track[];
	createdAt: string;
	updatedAt: string;
}

export type CreatePiece = Omit<Piece, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdatePiece = Partial<CreatePiece>;
