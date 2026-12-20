/**
 * Whether this page was reached by navigating inside the app, so "back" stays in Episodic.
 * AppShell counts route changes; a page opened straight from a link or a reload has none.
 */
let navigations = 0;

export function noteNavigation() {
  navigations++;
}

export function hasInAppHistory() {
  return navigations > 0;
}
