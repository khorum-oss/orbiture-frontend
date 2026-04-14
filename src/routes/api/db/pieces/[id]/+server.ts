import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { pieces } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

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

export const GET: RequestHandler = async ({ params }) => {
	const [row] = (await db.select().from(pieces).where(eq(pieces.id, params.id))) as PieceRow[];
	if (!row) throw error(404, 'Not found');
	return json(rowToPiece(row));
};

export const PUT: RequestHandler = async ({ params, request }) => {
	const body = await request.json();
	const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
	if (body.title !== undefined) updates.title = String(body.title);
	if (body.bpm !== undefined) updates.bpm = Number(body.bpm);
	if (body.timeSig !== undefined) {
		updates.timeSigNum = Number(body.timeSig.num);
		updates.timeSigDen = Number(body.timeSig.den);
	}
	if (body.tracks !== undefined) updates.data = JSON.stringify(body.tracks);

	const [row] = (await db
		.update(pieces)
		.set(updates)
		.where(eq(pieces.id, params.id))
		.returning()) as PieceRow[];
	if (!row) throw error(404, 'Not found');
	return json(rowToPiece(row));
};

export const DELETE: RequestHandler = async ({ params }) => {
	await db.delete(pieces).where(eq(pieces.id, params.id));
	return new Response(null, { status: 204 });
};
