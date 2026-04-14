import type { Repository } from '$lib/data/types';
import type { CreatePiece, Piece, UpdatePiece } from '$lib/tablature/types';
import { http } from '$lib/api/http';

const BASE_URL = '/api/db/pieces';

export function createLocalDbPieceRepo(): Repository<Piece, CreatePiece, UpdatePiece> {
	return {
		async getAll() {
			return http.get<Piece[]>(BASE_URL);
		},
		async getById(id: string) {
			return http.get<Piece | null>(`${BASE_URL}/${id}`);
		},
		async create(data: CreatePiece) {
			return http.post<Piece>(BASE_URL, data);
		},
		async update(id: string, data: UpdatePiece) {
			return http.put<Piece>(`${BASE_URL}/${id}`, data);
		},
		async delete(id: string) {
			await http.delete(`${BASE_URL}/${id}`);
		}
	};
}
