import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

const rss = `<?xml version="1.0"?><rss><channel>
  <item>
    <guid>letterboxd-review-1</guid><link>https://letterboxd.com/arienr/film/example/</link>
    <pubDate>Sat, 11 Jul 2026 23:42:27 +1200</pubDate>
    <letterboxd:watchedDate>2026-07-11</letterboxd:watchedDate>
    <letterboxd:filmTitle>Example</letterboxd:filmTitle><letterboxd:filmYear>2026</letterboxd:filmYear>
    <letterboxd:memberRating>3.5</letterboxd:memberRating><tmdb:movieId>1</tmdb:movieId>
    <description><![CDATA[<p><img src="https://example.com/poster.jpg"/></p><p>Great &amp; thoughtful.<br/>Would watch again.</p>]]></description>
  </item>
  <item>
    <guid>letterboxd-watch-2</guid><link>https://letterboxd.com/arienr/film/watch/</link>
    <letterboxd:filmTitle>Diary only</letterboxd:filmTitle>
    <description><![CDATA[<p>Watched today.</p>]]></description>
  </item>
</channel></rss>`;

afterEach(() => vi.restoreAllMocks());


describe("Letterboxd feed", () => {
	it("keeps diary entries but exposes only plain-text written reviews", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(rss));
		const ctx = createExecutionContext();
		const response = await worker.fetch(
			new IncomingRequest("http://example.com/letterboxd"),
			env,
			ctx,
		);
		await waitOnExecutionContext(ctx);

		const data = (await response.json()) as {
			entries: unknown[];
			reviews: Array<{ id: string; review: string; poster: string }>;
		};
		expect(data.entries).toHaveLength(2);
		expect(data.reviews).toHaveLength(1);
		expect(data.reviews[0]).toMatchObject(
			{
				id: "letterboxd-review-1",
				poster: "https://example.com/poster.jpg",
				review: "Great & thoughtful.\nWould watch again.",
			},
		);
	});
});
