import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { pieces } from '$lib/server/db/schema';

interface PieceRow {
	id: string;
	title: string;
	bpm: number;
	timeSigNum: number;
	timeSigDen: number;
	data: string;
	createdAt: string;
	updatedAt: string;
}

function rowToPiece(row: PieceRow) {
	return {
		id: row.id,
		title: row.title,
		bpm: row.bpm,
		timeSig: { num: row.timeSigNum, den: row.timeSigDen },
		tracks: JSON.parse(row.data),
		createdAt: row.createdAt,
		updatedAt: row.updatedAt
	};
}

export const GET: RequestHandler = async () => {
	const rows = (await db.select().from(pieces).all()) as PieceRow[];
	return json(rows.map(rowToPiece));
};

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json();
	const [row] = (await db
		.insert(pieces)
		.values({
			title: body.title ?? 'Untitled',
			bpm: body.bpm ?? 120,
			timeSigNum: body.timeSig?.num ?? 4,
			timeSigDen: body.timeSig?.den ?? 4,
			data: JSON.stringify(body.tracks ?? [])
		})
		.returning()) as PieceRow[];
	return json(rowToPiece(row), { status: 201 });
};
