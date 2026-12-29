import type { Experiment } from '../src/catalog';

export const addSocialCard = function(html: string, origin: string, game: Experiment): string {
	const tags: [string, string][] = [
		['twitter:card', 'summary_large_image'],
		['og:type', 'website'],
		['og:site_name', 'DeeGee Games'],
		['og:url', new URL(game.href, origin).href],
	];
	for (const prefix of ['og', 'twitter']) {
		tags.push(
			[`${prefix}:title`, game.title],
			[`${prefix}:description`, game.description],
		);
		if (game.thumbnail) {
			tags.push([`${prefix}:image`, new URL(game.thumbnail, origin).href]);
			if (game.thumbnailAlt) tags.push([`${prefix}:image:alt`, game.thumbnailAlt]);
		}
	}
	const markup = tags.map(function([key, value]) {
		const attribute = key.startsWith('og:') ? 'property' : 'name';
		return `<meta ${attribute}="${key}" content="${Bun.escapeHTML(value)}">`;
	}).join('\n');
	return new HTMLRewriter()
		.on('head', { element(head) { head.append(markup, { html: true }); } })
		.transform(html);
};
