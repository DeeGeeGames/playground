import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { experiments } from '../src/catalog';
import { addSocialCard } from './social';
import { addAnalytics } from './analytics';
import { collectFiles, discoverEntries, projectRoot } from './workspace';

export const buildWorkspace = async function(root: string, measurementId = ''): Promise<void> {
	if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
		throw new Error('GA_MEASUREMENT_ID must be a GA4 web stream ID (G-…).');
	}
	const entries = await discoverEntries(root);
	if (!entries.some(function(entry) { return entry.directory === ''; })) throw new Error('Missing root index.html');
	const pages = new Set(entries.map(function(entry) { return join('/', entry.directory, 'index.html'); }));
	const cname = Bun.file(join(root, 'CNAME'));
	const origin = new URL(`https://${(await cname.text()).trim()}`).origin;
	const cards = new Map(experiments.map(function(game) {
		return [new URL('index.html', new URL(game.legacyHref ?? game.href, origin)).pathname, game] as const;
	}));
	const files = await collectFiles(entries, true);
	const dist = join(root, 'dist');
	await rm(dist, { recursive: true, force: true });
	for (const [path, blob] of files) {
		const destination = join(dist, path);
		await mkdir(dirname(destination), { recursive: true });
		let contents: Blob | string = blob;
		if (pages.has(path)) {
			const game = cards.get(path);
			const html = await blob.text();
			const page = game ? addSocialCard(html, origin, game) : html;
			contents = measurementId ? addAnalytics(page, origin, measurementId) : page;
		}
		await Bun.write(destination, contents);
	}
	await Bun.write(join(dist, 'CNAME'), cname);
};

if (import.meta.main) {
	await buildWorkspace(projectRoot, Bun.env['GA_MEASUREMENT_ID']?.trim());
	console.log('Built workspace in dist/');
}
