# media-api

A small Cloudflare Worker that exposes JSON endpoints for Spotify top artists/tracks and recent Letterboxd diary entries and reviews.

## Endpoints

- `GET /spotify` returns top artists and top tracks from Spotify.
- `GET /letterboxd` returns recent Letterboxd entries from the RSS feed.

## Local development

Install dependencies:

```bash
npm install
```

Create a `.dev.vars` file with your Spotify credentials (Wrangler uses this in place of production secrets locally):

```
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SPOTIFY_REFRESH_TOKEN=your_refresh_token
```

Start the worker locally:

```bash
npm run dev
```

Run tests:

```bash
npm test
```

## Deploying

Set the required secrets (see below), then run:

```bash
npm run deploy
```

## Required secrets

Set these with Wrangler before deploying:

```bash
wrangler secret put SPOTIFY_CLIENT_ID
wrangler secret put SPOTIFY_CLIENT_SECRET
wrangler secret put SPOTIFY_REFRESH_TOKEN
```

## Notes

- CORS is currently limited to `https://arienr.github.io` and `http://localhost:5173`.
- Letterboxd data is fetched from the public RSS feed for `ArienR`.

## Example usage:

- https://arienr.github.io/music
- https://arienr.github.io/movies
