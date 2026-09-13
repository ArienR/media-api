export interface SpotifyTokenResponse {
	access_token: string;
	error?: string;
	error_description?: string;
}

interface SpotifyTopResponse {
	items: any[];
}

export interface LetterboxdEntry {
	title: string;
	year: string;
	rating: string;
	watchedDate: string;
	letterboxdUrl: string;
	poster: string;
	tmdbId: string;
}

export interface LetterboxdReview extends LetterboxdEntry {
	id: string;
	publishedAt: string;
	review: string;
}
