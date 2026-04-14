/**
 * Tablature editor state — Svelte 5 runes module.
 *
 * Holds the current Piece, the editor selection (cursor), and playback state.
 * Persistence is delegated to the existing `Repository<Piece>` registered in
 * `$lib/data/repositories/piece.repository`.
 */

import { browser } from '$app/environment';
import { get } from 'svelte/store';
import { dataSource } from '$lib/stores/data-source';
import { getRepository } from '$lib/data/registry';
import { DataSource } from '$lib/data/types';
import { logger } from '$lib/utils/logger';

import type { BeatDuration, Note, Piece } from './types';
import { NUM_STRINGS, STANDARD_TUNING } from './pitch';
import '$lib/data/repositories/piece.repository';

const ENTITY = 'piece';
const AUTOSAVE_DELAY_MS = 500;

function nowIso(): string {
	return new Date().toISOString();
}

function newId(): string {
	return crypto.randomUUID();
}

/** Build an empty starter piece with one track and a few empty beats to play with. */
export function createEmptyPiece(title = 'Untitled'): Piece {
	const ts = nowIso();
	const beats = Array.from({ length: 16 }, () => ({
		id: newId(),
		duration: '4' as BeatDuration,
		notes: [] as Note[]
	}));
	return {
		id: newId(),
		title,
		bpm: 120,
		timeSig: { num: 4, den: 4 },
		tracks: [
			{
				id: newId(),
				tuning: [...STANDARD_TUNING],
				beats
			}
		],
		createdAt: ts,
		updatedAt: ts
	};
}

interface Selection {
	beatIndex: number;
	stringIdx: number;
}

interface Playback {
	isPlaying: boolean;
	headBeatIndex: number;
}

interface SaveStatus {
	state: 'idle' | 'saving' | 'saved' | 'error';
	at: number;
}

class TablatureStore {
	piece: Piece = $state(createEmptyPiece());
	selection: Selection = $state({ beatIndex: 0, stringIdx: 0 });
	playback: Playback = $state({ isPlaying: false, headBeatIndex: 0 });
	saveStatus: SaveStatus = $state({ state: 'idle', at: 0 });
	loaded = $state(false);

	currentBeatDuration: BeatDuration = $state('4');

	private saveTimer: ReturnType<typeof setTimeout> | null = null;
	private suppressAutosave = false;

	get track() {
		return this.piece.tracks[0];
	}

	get measureBoundaries(): number[] {
		// Indices of the first beat of each measure beyond the first.
		const { num, den } = this.piece.timeSig;
		// A "measure" is `num` beats of the time-signature denominator. We
		// convert that to total quarter-note units and walk our beats summing
		// quarter-note equivalents.
		const measureQuarters = num * (4 / den);
		const result: number[] = [];
		let acc = 0;
		const beats = this.track.beats;
		for (let i = 0; i < beats.length; i++) {
			const q = 4 / Number(beats[i].duration);
			acc += q;
			if (acc >= measureQuarters - 1e-6 && i < beats.length - 1) {
				result.push(i + 1);
				acc = 0;
			}
		}
		return result;
	}

	setTitle(title: string) {
		this.piece.title = title;
		this.touch();
	}

	setBpm(bpm: number) {
		this.piece.bpm = Math.max(20, Math.min(400, Math.round(bpm) || 120));
		this.touch();
	}

	setTimeSig(num: number, den: number) {
		this.piece.timeSig = { num, den };
		this.touch();
	}

	setBeatDuration(d: BeatDuration) {
		this.currentBeatDuration = d;
		// Apply to the currently selected beat if it has no notes (so the user
		// can pick a duration before entering anything).
		const beat = this.track.beats[this.selection.beatIndex];
		if (beat && beat.notes.length === 0) {
			beat.duration = d;
			this.touch();
		}
	}

	setFretAtCursor(fret: number) {
		const beat = this.track.beats[this.selection.beatIndex];
		if (!beat) return;
		const idx = beat.notes.findIndex((n) => n.string === this.selection.stringIdx);
		if (idx >= 0) beat.notes[idx] = { string: this.selection.stringIdx, fret };
		else beat.notes.push({ string: this.selection.stringIdx, fret });
		beat.duration = this.currentBeatDuration;
		this.touch();
	}

	clearAtCursor() {
		const beat = this.track.beats[this.selection.beatIndex];
		if (!beat) return;
		const before = beat.notes.length;
		beat.notes = beat.notes.filter((n) => n.string !== this.selection.stringIdx);
		if (beat.notes.length !== before) this.touch();
	}

	moveCursor(dx: number, dy: number) {
		const maxBeat = this.track.beats.length - 1;
		this.selection = {
			beatIndex: Math.max(0, Math.min(maxBeat, this.selection.beatIndex + dx)),
			stringIdx: Math.max(0, Math.min(NUM_STRINGS - 1, this.selection.stringIdx + dy))
		};
	}

	setSelection(beatIndex: number, stringIdx: number) {
		this.selection = {
			beatIndex: Math.max(0, Math.min(this.track.beats.length - 1, beatIndex)),
			stringIdx: Math.max(0, Math.min(NUM_STRINGS - 1, stringIdx))
		};
	}

	insertBeatAfterCursor() {
		const idx = this.selection.beatIndex + 1;
		this.track.beats.splice(idx, 0, {
			id: newId(),
			duration: this.currentBeatDuration,
			notes: []
		});
		this.selection = { ...this.selection, beatIndex: idx };
		this.touch();
	}

	appendBeat() {
		this.track.beats.push({ id: newId(), duration: this.currentBeatDuration, notes: [] });
		this.touch();
	}

	deleteCurrentBeat() {
		if (this.track.beats.length <= 1) return;
		this.track.beats.splice(this.selection.beatIndex, 1);
		this.selection = {
			...this.selection,
			beatIndex: Math.max(0, this.selection.beatIndex - 1)
		};
		this.touch();
	}

	setPlayback(isPlaying: boolean, headBeatIndex = this.playback.headBeatIndex) {
		this.playback = { isPlaying, headBeatIndex };
	}

	setHeadBeat(idx: number) {
		this.playback.headBeatIndex = idx;
	}

	private touch() {
		this.piece.updatedAt = nowIso();
		this.queueSave();
	}

	private queueSave() {
		if (!browser || this.suppressAutosave) return;
		if (this.saveTimer) clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => this.save(), AUTOSAVE_DELAY_MS);
	}

	private getRepo() {
		// `piece` only has localStorage and SQLite implementations; mocked /
		// api fall back to localStorage so the editor still saves cleanly when
		// the rest of the app is configured to a different default.
		const source = get(dataSource);
		const supported: DataSource[] = [DataSource.LOCAL_STORAGE, DataSource.LOCAL_DB];
		const effective = supported.includes(source) ? source : DataSource.LOCAL_STORAGE;
		return getRepository<Piece>(ENTITY, effective);
	}

	async save(): Promise<void> {
		if (!browser) return;
		this.saveStatus = { state: 'saving', at: Date.now() };
		try {
			const repo = this.getRepo();
			const existing = await repo.getById(this.piece.id);
			if (existing) {
				await repo.update(this.piece.id, this.piece);
			} else {
				const created = await repo.create(this.piece);
				// Repos may assign a new id — adopt it transparently.
				if (created.id !== this.piece.id) this.piece.id = created.id;
			}
			this.saveStatus = { state: 'saved', at: Date.now() };
		} catch (e) {
			logger.error('Failed to save piece', e);
			this.saveStatus = { state: 'error', at: Date.now() };
		}
	}

	async load(): Promise<void> {
		if (!browser) return;
		try {
			const repo = this.getRepo();
			const all = await repo.getAll();
			if (all.length > 0) {
				this.suppressAutosave = true;
				// For v1, just use the most-recently-updated piece.
				const latest = [...all].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
				this.piece = latest;
				this.selection = { beatIndex: 0, stringIdx: 0 };
				this.suppressAutosave = false;
			}
			this.loaded = true;
		} catch (e) {
			logger.error('Failed to load piece', e);
			this.loaded = true;
		}
	}

	resetToEmpty() {
		this.suppressAutosave = true;
		this.piece = createEmptyPiece();
		this.selection = { beatIndex: 0, stringIdx: 0 };
		this.playback = { isPlaying: false, headBeatIndex: 0 };
		this.suppressAutosave = false;
		this.queueSave();
	}
}

export const tabStore = new TablatureStore();
