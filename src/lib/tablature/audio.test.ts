import { describe, it, expect } from 'vitest';
import { beatDurationSec, totalDurationSec } from './audio';
import type { Track } from './types';

describe('beatDurationSec', () => {
	it('returns 0.5s for a quarter at 120 BPM', () => {
		expect(beatDurationSec('4', 120)).toBeCloseTo(0.5, 6);
	});

	it('returns 1s for a quarter at 60 BPM', () => {
		expect(beatDurationSec('4', 60)).toBeCloseTo(1, 6);
	});

	it('returns 0.25s for an eighth at 120 BPM', () => {
		expect(beatDurationSec('8', 120)).toBeCloseTo(0.25, 6);
	});

	it('returns 2s for a half at 120 BPM', () => {
		expect(beatDurationSec('2', 120)).toBeCloseTo(1, 6);
	});

	it('returns 4s for a whole at 60 BPM', () => {
		expect(beatDurationSec('1', 60)).toBeCloseTo(4, 6);
	});
});

describe('totalDurationSec', () => {
	it('sums beat durations across a track', () => {
		const track: Track = {
			id: 't',
			tuning: [40, 45, 50, 55, 59, 64],
			beats: [
				{ id: 'a', duration: '4', notes: [] },
				{ id: 'b', duration: '4', notes: [] },
				{ id: 'c', duration: '8', notes: [] }
			]
		};
		// quarter + quarter + eighth at 120 = 0.5 + 0.5 + 0.25
		expect(totalDurationSec(track, 120)).toBeCloseTo(1.25, 6);
	});
});
