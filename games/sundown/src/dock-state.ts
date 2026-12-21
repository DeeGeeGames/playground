import type { World } from './model';

export type Choice = { title: string; value?: string; detail?: string; portrait?: number; run: () => void };
export type DockState = { hand?: number; good?: number; returnTo?: number };
export type Counter = {
	w: World;
	state: DockState;
	notify: (message: string) => void;
	fly: (id: number) => void;
	buy: (cost: number, success: string, fn: () => void) => void;
};
export const nested = function (state: DockState) {
	return state.hand !== undefined || state.good !== undefined;
};
export const leaveDockPage = function (state: DockState) {
	const row = state.returnTo ?? 0;
	delete state.hand;
	delete state.good;
	delete state.returnTo;
	return row;
};
