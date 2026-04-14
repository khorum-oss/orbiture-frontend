import { browser } from '$app/environment';
import type { Repository } from '$lib/data/types';
import type { CreatePiece, Piece, UpdatePiece } from '$lib/tablature/types';

const STORAGE_KEY = 'orbiture_pieces';

function readPieces(): Piece[] {
	if (!browser) return [];
	const raw = localStorage.getItem(STORAGE_KEY);
	if (!raw) return [];
	try {
		return JSON.parse(raw) as Piece[];
	} catch {
		return [];
	}
}

function writePieces(pieces: Piece[]): void {
	if (!browser) return;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(pieces));
}

export function createLocalStoragePieceRepo(): Repository<Piece, CreatePiece, UpdatePiece> {
	return {
		async getAll() {
			return readPieces();
		},
		async getById(id: string) {
			return readPieces().find((p) => p.id === id) ?? null;
		},
		async create(data: CreatePiece) {
			const pieces = readPieces();
			const now = new Date().toISOString();
			const piece: Piece = {
				...data,
				id: crypto.randomUUID(),
				createdAt: now,
				updatedAt: now
			};
			pieces.push(piece);
			writePieces(pieces);
			return piece;
		},
		async update(id: string, data: UpdatePiece) {
			const pieces = readPieces();
			const idx = pieces.findIndex((p) => p.id === id);
			if (idx === -1) throw new Error(`Piece not found: ${id}`);
			pieces[idx] = {
				...pieces[idx],
				...data,
				id: pieces[idx].id,
				updatedAt: new Date().toISOString()
			};
			writePieces(pieces);
			return pieces[idx];
		},
		async delete(id: string) {
			writePieces(readPieces().filter((p) => p.id !== id));
		}
	};
}
