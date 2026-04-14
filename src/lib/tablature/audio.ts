/**
 * Web Audio synth engine for tablature playback.
 *
 * Uses a Chris-Wilson lookahead scheduler so timing stays sample-accurate
 * even when the main thread stalls. No external dependencies.
 */

import type { Beat, BeatDuration, Piece, Track } from './types';
import { midiToFreq, stringFretToMidi } from './pitch';

/** Convert a beat's notated duration to seconds at the given BPM. */
export function beatDurationSec(duration: BeatDuration, bpm: number): number {
	// One quarter-note at `bpm` lasts `60/bpm` seconds. A beat with denominator
	// `d` lasts `4/d` quarter-notes, so its time = (60/bpm) * (4/d).
	return (60 / bpm) * (4 / Number(duration));
}

/** Sum of all beat durations in seconds. */
export function totalDurationSec(track: Track, bpm: number): number {
	return track.beats.reduce((sum, b) => sum + beatDurationSec(b.duration, bpm), 0);
}

export interface BeatTick {
	beatIndex: number;
	scheduledTime: number;
}

export type BeatTickListener = (tick: BeatTick) => void;

interface ActiveVoice {
	gain: GainNode;
	stop: number;
}

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.1;

export class SynthEngine {
	private ctx: AudioContext | null = null;
	private masterGain: GainNode | null = null;
	private intervalId: ReturnType<typeof setInterval> | null = null;
	private activeVoices: ActiveVoice[] = [];

	// playback cursor state
	private currentPiece: Piece | null = null;
	private currentTrackIdx = 0;
	private nextBeatIdx = 0;
	private nextBeatTime = 0;
	private listener: BeatTickListener | null = null;
	private playing = false;

	get isPlaying(): boolean {
		return this.playing;
	}

	get audioContext(): AudioContext | null {
		return this.ctx;
	}

	/** Lazily create / resume the AudioContext. Must be called from a user gesture. */
	async ensureContext(): Promise<AudioContext> {
		if (!this.ctx) {
			const Ctor =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			this.ctx = new Ctor();
			this.masterGain = this.ctx.createGain();
			this.masterGain.gain.value = 0.6;
			this.masterGain.connect(this.ctx.destination);
		}
		if (this.ctx.state === 'suspended') {
			await this.ctx.resume();
		}
		return this.ctx;
	}

	/**
	 * Schedule a single synth note at `startTime` (AudioContext time) lasting
	 * `durationSec` seconds. Two slightly detuned triangle oscillators give the
	 * voice some warmth; a short ADSR envelope keeps notes from clicking.
	 */
	playNote(midi: number, startTime: number, durationSec: number, velocity = 0.6): void {
		if (!this.ctx || !this.masterGain) return;
		const ctx = this.ctx;
		const freq = midiToFreq(midi);

		const voiceGain = ctx.createGain();
		voiceGain.connect(this.masterGain);

		const attack = 0.005;
		const decay = 0.06;
		const sustain = 0.7;
		const release = 0.08;
		const peak = velocity;
		const sustainLevel = peak * sustain;
		const noteEnd = startTime + Math.max(durationSec - release, attack + decay);

		voiceGain.gain.setValueAtTime(0, startTime);
		voiceGain.gain.linearRampToValueAtTime(peak, startTime + attack);
		voiceGain.gain.linearRampToValueAtTime(sustainLevel, startTime + attack + decay);
		voiceGain.gain.setValueAtTime(sustainLevel, noteEnd);
		voiceGain.gain.linearRampToValueAtTime(0.0001, noteEnd + release);

		const osc1 = ctx.createOscillator();
		osc1.type = 'triangle';
		osc1.frequency.setValueAtTime(freq, startTime);
		osc1.detune.setValueAtTime(-5, startTime);
		osc1.connect(voiceGain);

		const osc2 = ctx.createOscillator();
		osc2.type = 'triangle';
		osc2.frequency.setValueAtTime(freq, startTime);
		osc2.detune.setValueAtTime(5, startTime);
		osc2.connect(voiceGain);

		const stopTime = noteEnd + release + 0.02;
		osc1.start(startTime);
		osc2.start(startTime);
		osc1.stop(stopTime);
		osc2.stop(stopTime);

		this.activeVoices.push({ gain: voiceGain, stop: stopTime });
		// Trim already-finished voices so the array doesn't grow unbounded.
		const now = ctx.currentTime;
		this.activeVoices = this.activeVoices.filter((v) => v.stop > now);
	}

	/**
	 * Begin playback of `piece` starting at `fromBeatIndex`. `onBeatTick` is
	 * called whenever a new beat is scheduled so the UI can sync its playhead.
	 */
	async playPiece(
		piece: Piece,
		fromBeatIndex = 0,
		trackIdx = 0,
		onBeatTick?: BeatTickListener
	): Promise<void> {
		const ctx = await this.ensureContext();
		this.stop();

		this.currentPiece = piece;
		this.currentTrackIdx = trackIdx;
		this.nextBeatIdx = fromBeatIndex;
		this.nextBeatTime = ctx.currentTime + 0.05;
		this.listener = onBeatTick ?? null;
		this.playing = true;

		this.scheduleAhead();
		this.intervalId = setInterval(() => this.scheduleAhead(), LOOKAHEAD_INTERVAL_MS);
	}

	private scheduleAhead(): void {
		if (!this.ctx || !this.currentPiece) return;
		const track = this.currentPiece.tracks[this.currentTrackIdx];
		if (!track) {
			this.stop();
			return;
		}
		const horizon = this.ctx.currentTime + SCHEDULE_AHEAD_SEC;

		while (this.nextBeatIdx < track.beats.length && this.nextBeatTime < horizon) {
			const beat = track.beats[this.nextBeatIdx];
			const dur = beatDurationSec(beat.duration, this.currentPiece.bpm);
			this.scheduleBeat(beat, this.nextBeatTime, dur, track);
			this.listener?.({ beatIndex: this.nextBeatIdx, scheduledTime: this.nextBeatTime });
			this.nextBeatTime += dur;
			this.nextBeatIdx += 1;
		}

		if (this.nextBeatIdx >= track.beats.length) {
			// All beats scheduled — let the last one ring out, then stop.
			const remaining = Math.max(0, this.nextBeatTime - this.ctx.currentTime);
			setTimeout(() => this.stop(), (remaining + 0.3) * 1000);
		}
	}

	private scheduleBeat(beat: Beat, startTime: number, durationSec: number, track: Track): void {
		// Notes inside a beat are slightly shorter than the beat itself so
		// successive beats don't bleed into each other.
		const noteDur = durationSec * 0.95;
		for (const note of beat.notes) {
			const midi = stringFretToMidi(note.string, note.fret, track.tuning);
			this.playNote(midi, startTime, noteDur);
		}
	}

	/** Stop playback immediately and silence any ringing voices. */
	stop(): void {
		if (this.intervalId !== null) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
		this.playing = false;
		this.currentPiece = null;
		this.listener = null;

		if (this.ctx) {
			const now = this.ctx.currentTime;
			for (const voice of this.activeVoices) {
				try {
					voice.gain.gain.cancelScheduledValues(now);
					voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
					voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.05);
				} catch {
					// gain may already be disconnected — ignore
				}
			}
		}
		this.activeVoices = [];
	}

	/** Preview a single note (e.g. when the user types a fret). */
	async previewNote(midi: number, durationSec = 0.4): Promise<void> {
		const ctx = await this.ensureContext();
		this.playNote(midi, ctx.currentTime, durationSec);
	}
}

/** Singleton instance shared across the app. */
let sharedEngine: SynthEngine | null = null;

export function getSynthEngine(): SynthEngine {
	if (!sharedEngine) sharedEngine = new SynthEngine();
	return sharedEngine;
}
