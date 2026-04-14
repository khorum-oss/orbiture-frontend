import { DataSource } from '$lib/data/types';
import type { Repository } from '$lib/data/types';
import { registerEntity } from '$lib/data/registry';
import type { CreatePiece, Piece, UpdatePiece } from '$lib/tablature/types';
import { createLocalStoragePieceRepo } from '$lib/data/sources/local-storage/piece.ls';
import { createLocalDbPieceRepo } from '$lib/data/sources/local-db/piece.db';

/**
 * The mocked and api sources aren't implemented yet — we register a stub for
 * each so the registry doesn't blow up if the user toggles dataSource. The
 * tablature store falls back to LOCAL_STORAGE for unsupported sources.
 */
function createUnimplementedPieceRepo(source: string): Repository<Piece, CreatePiece, UpdatePiece> {
	const fail = () => {
		throw new Error(`Piece repository not implemented for source: ${source}`);
	};
	return {
		async getAll() {
			fail();
			return [];
		},
		async getById() {
			fail();
			return null;
		},
		async create() {
			fail();
			return {} as Piece;
		},
		async update() {
			fail();
			return {} as Piece;
		},
		async delete() {
			fail();
		}
	};
}

registerEntity<Piece>('piece', {
	[DataSource.MOCKED]: () => createUnimplementedPieceRepo('mocked'),
	[DataSource.LOCAL_STORAGE]: createLocalStoragePieceRepo,
	[DataSource.API]: () => createUnimplementedPieceRepo('api'),
	[DataSource.LOCAL_DB]: createLocalDbPieceRepo
});
