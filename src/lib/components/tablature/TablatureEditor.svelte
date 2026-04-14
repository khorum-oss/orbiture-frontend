<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { tabStore } from '$lib/tablature/store.svelte';
	import { getSynthEngine, beatDurationSec } from '$lib/tablature/audio';
	import { stringFretToMidi, NUM_STRINGS } from '$lib/tablature/pitch';
	import TablatureToolbar from './TablatureToolbar.svelte';
	import TablatureStaff from './TablatureStaff.svelte';

	let staffRef: TablatureStaff | undefined = $state();
	let pendingDigit: { value: number; timer: ReturnType<typeof setTimeout> } | null = null;

	const synth = getSynthEngine();

	// Array of AudioContext times indexed by beat. Built each time playback
	// starts; consumed by the rAF loop that drives the playhead. Plain array
	// (not a Map / SvelteMap) since it's read inside rAF, not reactively.
	let scheduleTimes: number[] = [];
	let rafId: number | null = null;
	let playStartTime = 0;

	const LEFT_GUTTER = 56;
	const BEAT_WIDTH = 44;

	function commitDigit(value: number) {
		tabStore.setFretAtCursor(value);
		const note = tabStore.track.beats[tabStore.selection.beatIndex].notes.find(
			(n) => n.string === tabStore.selection.stringIdx
		);
		if (note) {
			const midi = stringFretToMidi(note.string, note.fret, tabStore.track.tuning);
			void synth.previewNote(midi);
		}
	}

	function handleDigit(d: number) {
		if (pendingDigit) {
			clearTimeout(pendingDigit.timer);
			const combined = pendingDigit.value * 10 + d;
			pendingDigit = null;
			if (combined <= 24) {
				commitDigit(combined);
				return;
			}
			// fall through and treat the new digit as a fresh fret
		}
		// Buffer this digit for ~350ms in case the user types a second digit.
		pendingDigit = {
			value: d,
			timer: setTimeout(() => {
				if (pendingDigit) {
					commitDigit(pendingDigit.value);
					pendingDigit = null;
				}
			}, 350)
		};
	}

	function flushPendingDigit() {
		if (pendingDigit) {
			clearTimeout(pendingDigit.timer);
			commitDigit(pendingDigit.value);
			pendingDigit = null;
		}
	}

	async function startPlayback() {
		flushPendingDigit();
		await synth.ensureContext();
		const fromBeat = tabStore.playback.headBeatIndex || 0;
		// Pre-compute schedule offsets so the playhead can move smoothly between
		// listener ticks (the engine only emits a tick when each beat is
		// scheduled, which may be ~25ms apart).
		const ctx = synth.audioContext!;
		playStartTime = ctx.currentTime + 0.05;
		let acc = playStartTime;
		scheduleTimes = new Array(tabStore.track.beats.length).fill(0);
		for (let i = fromBeat; i < tabStore.track.beats.length; i++) {
			scheduleTimes[i] = acc;
			acc += beatDurationSec(tabStore.track.beats[i].duration, tabStore.piece.bpm);
		}
		tabStore.setPlayback(true, fromBeat);
		startPlayheadLoop();
		await synth.playPiece(tabStore.piece, fromBeat, 0, ({ beatIndex }) => {
			tabStore.setHeadBeat(beatIndex);
		});
	}

	function stopPlayback() {
		synth.stop();
		tabStore.setPlayback(false, 0);
		stopPlayheadLoop();
		const ph = staffRef?.getPlayhead();
		if (ph) {
			ph.setAttribute('x1', String(LEFT_GUTTER));
			ph.setAttribute('x2', String(LEFT_GUTTER));
		}
	}

	function pausePlayback() {
		// Pause = stop, but remember where the head is so Play resumes there.
		const head = tabStore.playback.headBeatIndex;
		synth.stop();
		stopPlayheadLoop();
		tabStore.setPlayback(false, head);
	}

	function togglePlay() {
		if (tabStore.playback.isPlaying) pausePlayback();
		else void startPlayback();
	}

	function startPlayheadLoop() {
		const ph = staffRef?.getPlayhead();
		const scroller = staffRef?.getScroller();
		if (!ph || !scroller) return;

		const tick = () => {
			const ctx = synth.audioContext;
			if (!ctx || !synth.isPlaying) {
				rafId = null;
				return;
			}
			const now = ctx.currentTime;
			// Find which beat the cursor is currently inside (linear scan; the
			// schedule array is small and sorted by index).
			let activeIdx = -1;
			let activeStart = 0;
			let activeEnd = 0;
			const beats = tabStore.track.beats;
			for (let i = 0; i < beats.length; i++) {
				const t = scheduleTimes[i];
				if (!t) continue;
				const dur = beatDurationSec(beats[i].duration, tabStore.piece.bpm);
				if (now >= t && now < t + dur) {
					activeIdx = i;
					activeStart = t;
					activeEnd = t + dur;
					break;
				}
			}
			if (activeIdx >= 0) {
				const progress = (now - activeStart) / (activeEnd - activeStart);
				const x = LEFT_GUTTER + activeIdx * BEAT_WIDTH + progress * BEAT_WIDTH;
				ph.setAttribute('x1', String(x));
				ph.setAttribute('x2', String(x));

				// Auto-scroll horizontally so the playhead stays visible.
				const left = scroller.scrollLeft;
				const right = left + scroller.clientWidth;
				if (x > right - 80) {
					scroller.scrollLeft = x - scroller.clientWidth + 160;
				} else if (x < left) {
					scroller.scrollLeft = Math.max(0, x - 80);
				}
			}
			rafId = requestAnimationFrame(tick);
		};

		rafId = requestAnimationFrame(tick);
	}

	function stopPlayheadLoop() {
		if (rafId !== null) {
			cancelAnimationFrame(rafId);
			rafId = null;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		// Don't hijack typing in the toolbar inputs.
		const target = e.target as HTMLElement;
		if (
			target &&
			(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
		) {
			return;
		}

		if (/^[0-9]$/.test(e.key)) {
			e.preventDefault();
			handleDigit(Number(e.key));
			return;
		}

		switch (e.key) {
			case 'ArrowLeft':
				e.preventDefault();
				flushPendingDigit();
				tabStore.moveCursor(-1, 0);
				break;
			case 'ArrowRight':
				e.preventDefault();
				flushPendingDigit();
				if (tabStore.selection.beatIndex >= tabStore.track.beats.length - 1) {
					tabStore.appendBeat();
				}
				tabStore.moveCursor(1, 0);
				break;
			case 'ArrowUp':
				e.preventDefault();
				flushPendingDigit();
				tabStore.moveCursor(0, -1);
				break;
			case 'ArrowDown':
				e.preventDefault();
				flushPendingDigit();
				tabStore.moveCursor(0, 1);
				break;
			case 'Backspace':
			case 'Delete':
				e.preventDefault();
				if (pendingDigit) {
					clearTimeout(pendingDigit.timer);
					pendingDigit = null;
					return;
				}
				tabStore.clearAtCursor();
				break;
			case ' ':
				e.preventDefault();
				togglePlay();
				break;
			case 'Enter':
				e.preventDefault();
				flushPendingDigit();
				tabStore.insertBeatAfterCursor();
				break;
			case '[':
				e.preventDefault();
				cycleDuration(-1);
				break;
			case ']':
				e.preventDefault();
				cycleDuration(1);
				break;
		}
	}

	function cycleDuration(dir: number) {
		const order: ('1' | '2' | '4' | '8' | '16')[] = ['1', '2', '4', '8', '16'];
		const idx = order.indexOf(tabStore.currentBeatDuration);
		const next = order[(idx + dir + order.length) % order.length];
		tabStore.setBeatDuration(next);
	}

	onMount(() => {
		void tabStore.load();
		window.addEventListener('keydown', handleKeydown);
	});

	onDestroy(() => {
		window.removeEventListener('keydown', handleKeydown);
		stopPlayback();
	});

	// Expose for satisfying the unused warning on NUM_STRINGS import
	void NUM_STRINGS;
</script>

<div class="flex h-full flex-col">
	<TablatureToolbar onPlay={togglePlay} onStop={stopPlayback} />
	<div class="flex-1 overflow-hidden">
		<TablatureStaff bind:this={staffRef} />
	</div>
	<div
		class="border-t border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-500"
		aria-hidden="true"
	>
		<span class="font-medium">Keys:</span>
		<span class="ml-2"
			>0–24 fret · ←/→/↑/↓ move · Space play/pause · ⏎ insert beat · ⌫ clear · [ ] duration</span
		>
	</div>
</div>
