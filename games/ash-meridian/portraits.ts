export const pilotArt = function (id: number): string {
	return `./crew/${id % 12}.webp`;
};
