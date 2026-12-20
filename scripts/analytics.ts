// The build supplies only a validated public stream ID and the HTTPS origin from CNAME.
export const addAnalytics = function(html: string, origin: string, measurementId: string): string {
	const tag = `<script>
if (location.origin === ${JSON.stringify(origin)}) {
	window.dataLayer = window.dataLayer || [];
	window.gtag = function () { window.dataLayer.push(arguments); };
	window.gtag('js', new Date());
	window.gtag('config', '${measurementId}', {
		allow_google_signals: false,
		allow_ad_personalization_signals: false
	});
	const game = location.pathname.match(/^\\/games\\/([^/]+)\\//);
	if (game) {
		window.gtag('event', 'game_open', {
			game_id: game[1],
			game_name: document.title.split(' · ')[0] || game[1],
			launch_mode: window.self === window.top ? 'standalone' : 'embedded'
		});
	}
	const script = document.createElement('script');
	script.async = true;
	script.src = 'https://www.googletagmanager.com/gtag/js?id=${measurementId}';
	document.head.append(script);
}
</script>`;
	// Pages that have graduated to another site redirect to their canonical URL.
	let moved = false;
	const tagged = new HTMLRewriter()
		.on('link[rel="canonical"][href]', {
			element(link) {
				const href = link.getAttribute('href');
				if (href && new URL(href, origin).origin !== origin) moved = true;
			},
		})
		.on('head', { element(head) { head.append(tag, { html: true }); } })
		.transform(html);
	if (moved) return html;
	// HTML permits omitting the head tags. The rewriter never sees those end tags.
	return tagged === html ? html + tag : tagged;
};
