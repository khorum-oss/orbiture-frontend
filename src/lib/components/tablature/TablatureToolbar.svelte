<script lang="ts">
	import { tabStore } from '$lib/tablature/store.svelte';
	import { BEAT_DURATIONS, type BeatDuration } from '$lib/tablature/types';

	interface Props {
		onPlay: () => void;
		onStop: () => void;
	}

	let { onPlay, onStop }: Props = $props();

	const durationLabels: Record<BeatDuration, string> = {
		'1': 'whole',
		'2': 'half',
		'4': 'quarter',
		'8': 'eighth',
		'16': '16th'
	};

	const durationGlyphs: Record<BeatDuration, string> = {
		'1': '𝅝',
		'2': '𝅗𝅥',
		'4': '♩',
		'8': '♪',
		'16': '𝅘𝅥𝅯'
	};

	function saveStatusLabel(): string {
		switch (tabStore.saveStatus.state) {
			case 'saving':
				return 'Saving…';
			case 'saved':
				return 'Saved';
			case 'error':
				return 'Save failed';
			default:
				return '';
		}
	}
</script>

<div class="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
	<input
		type="text"
		value={tabStore.piece.title}
		oninput={(e) => tabStore.setTitle(e.currentTarget.value)}
		placeholder="Untitled"
		class="w-48 rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
		aria-label="Piece title"
	/>

	<div class="flex items-center gap-1.5">
		<label for="bpm-input" class="text-xs font-medium text-gray-600">BPM</label>
		<input
			id="bpm-input"
			type="number"
			min="20"
			max="400"
			value={tabStore.piece.bpm}
			oninput={(e) => tabStore.setBpm(Number(e.currentTarget.value))}
			class="w-16 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
		/>
	</div>

	<div class="flex items-center gap-1.5">
		<span class="text-xs font-medium text-gray-600">Time</span>
		<select
			value={`${tabStore.piece.timeSig.num}/${tabStore.piece.timeSig.den}`}
			onchange={(e) => {
				const [n, d] = e.currentTarget.value.split('/').map(Number);
				tabStore.setTimeSig(n, d);
			}}
			class="rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
		>
			<option value="2/4">2/4</option>
			<option value="3/4">3/4</option>
			<option value="4/4">4/4</option>
			<option value="6/8">6/8</option>
		</select>
	</div>

	<div class="flex items-center gap-0.5 rounded-md border border-gray-300 p-0.5">
		{#each BEAT_DURATIONS as d (d)}
			<button
				type="button"
				onclick={() => tabStore.setBeatDuration(d)}
				class="rounded px-2 py-1 text-base leading-none {tabStore.currentBeatDuration === d
					? 'bg-indigo-600 text-white'
					: 'text-gray-600 hover:bg-gray-100'}"
				aria-label={durationLabels[d]}
				title={durationLabels[d]}
			>
				{durationGlyphs[d]}
			</button>
		{/each}
	</div>

	<div class="ml-auto flex items-center gap-2">
		<span class="text-xs text-gray-500" aria-live="polite">{saveStatusLabel()}</span>
		<button
			type="button"
			onclick={onPlay}
			class="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
		>
			{tabStore.playback.isPlaying ? 'Pause' : 'Play'}
		</button>
		<button
			type="button"
			onclick={onStop}
			disabled={!tabStore.playback.isPlaying}
			class="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
		>
			Stop
		</button>
	</div>
</div>
