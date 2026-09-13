import { SpotifyTokenResponse, SpotifyTopResponse, LetterboxdEntry, LetterboxdReview } from './types/types';

function errorResponse(message: string, status: number, details?: unknown): Response {
	return new Response(JSON.stringify({ error: message, details }), {
		status,
		headers: { 'Content-Type': 'application/json' },
	});
}

function corsHeaders(request: Request): Record<string, string> {
	const origin = request.headers.get('Origin') || '';
	const allowedOrigins = ['https://arienr.github.io', 'http://localhost:5173'];
	return {
		'Content-Type': 'application/json',
		'Access-Control-Allow-Origin': allowedOrigins.includes(origin) ? origin : allowedOrigins[0],
	};
}

async function handleSpotify(request: Request, env: Env): Promise<Response> {
	let tokenData: SpotifyTokenResponse;
	try {
		const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				Authorization: 'Basic ' + btoa(env.SPOTIFY_CLIENT_ID + ':' + env.SPOTIFY_CLIENT_SECRET),
			},
			body: new URLSearchParams({
				grant_type: 'refresh_token',
				refresh_token: env.SPOTIFY_REFRESH_TOKEN,
			}),
		});

		tokenData = (await tokenResponse.json()) as SpotifyTokenResponse;

		if (!tokenResponse.ok || tokenData.error) {
			const status = tokenResponse.status === 401 ? 401 : 500;
			return errorResponse('Failed to get access token', status, tokenData.error_description);
		}
	} catch (e) {
		return errorResponse('Token request failed', 500, String(e));
	}

	const accessToken = tokenData.access_token;

	let artistsData: SpotifyTopResponse;
	let tracksData: SpotifyTopResponse;

	try {
		const [artistsResponse, tracksResponse] = await Promise.all([
			fetch('https://api.spotify.com/v1/me/top/artists?limit=5&time_range=short_term', {
				headers: { Authorization: 'Bearer ' + accessToken },
			}),
			fetch('https://api.spotify.com/v1/me/top/tracks?limit=5&time_range=short_term', {
				headers: { Authorization: 'Bearer ' + accessToken },
			}),
		]);

		if (!artistsResponse.ok) {
			return errorResponse('Failed to fetch top artists', artistsResponse.status === 401 ? 401 : 500);
		}
		if (!tracksResponse.ok) {
			return errorResponse('Failed to fetch top tracks', tracksResponse.status === 401 ? 401 : 500);
		}

		[artistsData, tracksData] = await Promise.all([
			artistsResponse.json() as Promise<SpotifyTopResponse>,
			tracksResponse.json() as Promise<SpotifyTopResponse>,
		]);
	} catch (e) {
		return errorResponse('Spotify fetch failed', 500, String(e));
	}

	return new Response(JSON.stringify({ artists: artistsData.items, tracks: tracksData.items }), { headers: corsHeaders(request) });
}

function extractTagValue(xml: string, tag: string): string {
	const escapedTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const match = xml.match(
		new RegExp(`<${escapedTag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${escapedTag}>|<${escapedTag}[^>]*>([\\s\\S]*?)</${escapedTag}>`),
	);
	return match ? (match[1] ?? match[2] ?? '').trim() : '';
}

function extractPosterUrl(description: string): string {
	const match = description.match(/<img src="([^"]+)"/);
	return match ? match[1] : '';
}

function decodeHtml(value: string): string {
	const named: Record<string, string> = {
		'&amp;': '&',
		'&apos;': "'",
		'&gt;': '>',
		'&lt;': '<',
		'&nbsp;': ' ',
		'&quot;': '"',
	};
	return value
		.replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(parseInt(code, 10)))
		.replace(/&(amp|apos|gt|lt|nbsp|quot);/g, (entity) => named[entity]);
}

function extractReviewText(description: string): string {
	return decodeHtml(
		description
			.replace(/<p>\s*<img\b[^>]*>\s*<\/p>/gi, '')
			.replace(/<br\s*\/?\s*>/gi, '\n')
			.replace(/<\/p\s*>/gi, '\n\n')
			.replace(/<[^>]*>/g, ''),
	)
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

async function handleLetterboxd(request: Request): Promise<Response> {
	let xml: string;
	try {
		const rssResponse = await fetch('https://letterboxd.com/ArienR/rss/', {
			headers: { 'User-Agent': 'personal-site-worker/1.0' },
		});
		if (!rssResponse.ok) {
			return errorResponse('Failed to fetch Letterboxd RSS', rssResponse.status);
		}
		xml = await rssResponse.text();
	} catch (e) {
		return errorResponse('Letterboxd fetch failed', 500, String(e));
	}

	// Split the feed into individual <item> blocks, skip the channel-level metadata
	const itemMatches = xml.match(/<item>([\s\S]*?)<\/item>/g) ?? [];

	const entries: LetterboxdEntry[] = itemMatches.map((item) => ({
		title: extractTagValue(item, 'letterboxd:filmTitle'),
		year: extractTagValue(item, 'letterboxd:filmYear'),
		rating: extractTagValue(item, 'letterboxd:memberRating'),
		watchedDate: extractTagValue(item, 'letterboxd:watchedDate'),
		letterboxdUrl: extractTagValue(item, 'link'),
		poster: extractPosterUrl(extractTagValue(item, 'description')),
		tmdbId: extractTagValue(item, 'tmdb:movieId'),
	}));
	const reviews: LetterboxdReview[] = itemMatches
		.filter((item) => extractTagValue(item, 'guid').startsWith('letterboxd-review-'))
		.map((item) => {
			const description = extractTagValue(item, 'description');
			return {
				id: extractTagValue(item, 'guid'),
				title: extractTagValue(item, 'letterboxd:filmTitle'),
				year: extractTagValue(item, 'letterboxd:filmYear'),
				rating: extractTagValue(item, 'letterboxd:memberRating'),
				watchedDate: extractTagValue(item, 'letterboxd:watchedDate'),
				publishedAt: extractTagValue(item, 'pubDate'),
				letterboxdUrl: extractTagValue(item, 'link'),
				poster: extractPosterUrl(description),
				tmdbId: extractTagValue(item, 'tmdb:movieId'),
				review: extractReviewText(description),
			};
		});

	return new Response(JSON.stringify({ entries, reviews }), { headers: corsHeaders(request) });
}

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const { pathname } = new URL(request.url);

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: corsHeaders(request) });
		}

		if (pathname === '/spotify') return handleSpotify(request, env);
		if (pathname === '/letterboxd') return handleLetterboxd(request);

		return errorResponse('Not found', 404);
	},
} satisfies ExportedHandler<Env>;
