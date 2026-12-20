import { mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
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
	const origin = measurementId ? new URL(`https://${(await cname.text()).trim()}`).origin : undefined;
	const files = await collectFiles(entries, true);
	const dist = join(root, 'dist');
	await rm(dist, { recursive: true, force: true });
	for (const [path, blob] of files) {
		const destination = join(dist, path);
		await mkdir(dirname(destination), { recursive: true });
		const contents = origin && pages.has(path) ? addAnalytics(await blob.text(), origin, measurementId) : blob;
		await Bun.write(destination, contents);
	}
	await Bun.write(join(dist, 'CNAME'), cname);
};

if (import.meta.main) {
	await buildWorkspace(projectRoot, Bun.env['GA_MEASUREMENT_ID']?.trim());
	console.log('Built workspace in dist/');
}
