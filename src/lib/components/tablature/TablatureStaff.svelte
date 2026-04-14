<script lang="ts">
	import { tabStore } from '$lib/tablature/store.svelte';
	import { NUM_STRINGS, STRING_LABELS } from '$lib/tablature/pitch';

	const STAFF_LINE_GAP = 26;
	const TOP_PADDING = 24;
	const BOTTOM_PADDING = 24;
	const BEAT_WIDTH = 44;
	const LEFT_GUTTER = 56;

	const staffHeight = TOP_PADDING + (NUM_STRINGS - 1) * STAFF_LINE_GAP + BOTTOM_PADDING;

	function stringY(s: number): number {
		return TOP_PADDING + s * STAFF_LINE_GAP;
	}

	function beatX(i: number): number {
		return LEFT_GUTTER + i * BEAT_WIDTH + BEAT_WIDTH / 2;
	}

	const beats = $derived(tabStore.track.beats);
	const totalWidth = $derived(LEFT_GUTTER + beats.length * BEAT_WIDTH + BEAT_WIDTH);
	const measureBoundaries = $derived(tabStore.measureBoundaries);
	const selection = $derived(tabStore.selection);

	let scrollerEl: HTMLDivElement | undefined = $state();
	let playheadEl: SVGLineElement | undefined = $state();

	export function getScroller(): HTMLDivElement | undefined {
		return scrollerEl;
	}

	export function getPlayhead(): SVGLineElement | undefined {
		return playheadEl;
	}

	function handleCellClick(beatIndex: number, stringIdx: number) {
		tabStore.setSelection(beatIndex, stringIdx);
	}

	// When selection moves via keyboard, keep the cursor visible.
	$effect(() => {
		const x = beatX(selection.beatIndex);
		if (!scrollerEl) return;
		const left = scrollerEl.scrollLeft;
		const right = left + scrollerEl.clientWidth;
		if (x < left + LEFT_GUTTER + 20) {
			scrollerEl.scrollTo({ left: Math.max(0, x - LEFT_GUTTER - 40), behavior: 'smooth' });
		} else if (x > right - 40) {
			scrollerEl.scrollTo({
				left: x - scrollerEl.clientWidth + 80,
				behavior: 'smooth'
			});
		}
	});
</script>

<div
	bind:this={scrollerEl}
	class="relative h-full w-full overflow-auto bg-white"
	data-testid="tab-staff-scroller"
>
	<svg
		xmlns="http://www.w3.org/2000/svg"
		width={totalWidth}
		height={staffHeight}
		class="block select-none"
	>
		<!-- Tuning labels in left gutter -->
		{#each STRING_LABELS as label, s (s)}
			<text
				x={LEFT_GUTTER - 14}
				y={stringY(s) + 4}
				text-anchor="end"
				class="fill-gray-500 font-mono text-xs"
			>
				{label}
			</text>
		{/each}

		<!-- Staff lines -->
		{#each Array(NUM_STRINGS), s (s)}
			<line
				x1={LEFT_GUTTER}
				x2={totalWidth - 8}
				y1={stringY(s)}
				y2={stringY(s)}
				stroke="#d1d5db"
				stroke-width="1"
			/>
		{/each}

		<!-- Left and right barlines -->
		<line
			x1={LEFT_GUTTER}
			x2={LEFT_GUTTER}
			y1={stringY(0)}
			y2={stringY(NUM_STRINGS - 1)}
			stroke="#9ca3af"
			stroke-width="2"
		/>

		<!-- Measure barlines -->
		{#each measureBoundaries as bIdx (bIdx)}
			<line
				x1={LEFT_GUTTER + bIdx * BEAT_WIDTH}
				x2={LEFT_GUTTER + bIdx * BEAT_WIDTH}
				y1={stringY(0)}
				y2={stringY(NUM_STRINGS - 1)}
				stroke="#9ca3af"
				stroke-width="1"
			/>
		{/each}

		<!-- Selection cursor -->
		<rect
			x={LEFT_GUTTER + selection.beatIndex * BEAT_WIDTH + 2}
			y={stringY(selection.stringIdx) - 11}
			width={BEAT_WIDTH - 4}
			height={22}
			rx="4"
			fill="rgba(99, 102, 241, 0.15)"
			stroke="#6366f1"
			stroke-width="1.5"
		/>

		<!-- Click cells (one per beat per string) -->
		{#each beats as beat, bi (beat.id)}
			{#each Array(NUM_STRINGS), s (s)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<rect
					x={LEFT_GUTTER + bi * BEAT_WIDTH}
					y={stringY(s) - STAFF_LINE_GAP / 2}
					width={BEAT_WIDTH}
					height={STAFF_LINE_GAP}
					fill="transparent"
					class="cursor-pointer"
					role="button"
					tabindex="-1"
					aria-label="Select beat {bi + 1} string {s + 1}"
					onclick={() => handleCellClick(bi, s)}
				/>
			{/each}
		{/each}

		<!-- Note fret numbers -->
		{#each beats as beat, bi (beat.id)}
			{#each beat.notes as note (note.string)}
				<g>
					<rect
						x={beatX(bi) - 11}
						y={stringY(note.string) - 9}
						width={22}
						height={18}
						rx="3"
						fill="white"
					/>
					<text
						x={beatX(bi)}
						y={stringY(note.string) + 4}
						text-anchor="middle"
						class="fill-indigo-700 font-mono text-sm font-semibold"
					>
						{note.fret}
					</text>
				</g>
			{/each}
		{/each}

		<!-- Playhead -->
		<line
			bind:this={playheadEl}
			x1={LEFT_GUTTER}
			x2={LEFT_GUTTER}
			y1={stringY(0) - 14}
			y2={stringY(NUM_STRINGS - 1) + 14}
			stroke="#ef4444"
			stroke-width="2"
			style:opacity={tabStore.playback.isPlaying ? '1' : '0'}
		/>
	</svg>
</div>
