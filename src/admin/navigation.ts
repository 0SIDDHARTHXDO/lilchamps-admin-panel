// Only intercept ordinary document links inside the signed-in workspace. Anchors
// retain real hrefs for keyboard activation, copy link, new tabs and no-JS use.
export function staffDestination(event: MouseEvent, anchor: HTMLAnchorElement, here: URL) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      anchor.hasAttribute('download') || (anchor.target && anchor.target.toLowerCase() !== '_self') || anchor.relList.contains('external')) return null;
  const to = new URL(anchor.href, here);
  if (to.origin !== here.origin || to.username || to.password || !/^https?:$/.test(to.protocol) ||
      !/^\/admin(?:\/|$)/.test(to.pathname) || /^\/admin\/(login|logout|reset)(?:\/|$)/.test(to.pathname) || to.hash) return null;
  return to;
}

const dirtyForms = new Set<symbol>();
export function registerDirty() {
  const key = Symbol();
  dirtyForms.add(key);
  return () => { dirtyForms.delete(key); };
}
export const canLeaveDesk = () => !dirtyForms.size || window.confirm('Leave this workspace and discard unsaved changes?');

const route = (location: Location | URL) => location.pathname + location.search;
const marker = 'schoolOfficeIndex';
// The only state written to history is an index, never staff identity, records,
// query results, draft contents or tokens. Popstate is not cancelable: undo a
// declined traversal with its exact delta rather than pushing a duplicate entry.
export function staffHistory(w: Window, changed: (route: string, action: 'push' | 'pop') => void, mayLeave = canLeaveDesk) {
  const { history, location } = w;
  const indexOf = () => Number.isSafeInteger(history.state?.[marker]) ? history.state[marker] as number : null;
  let index = indexOf() ?? 0;
  let current = route(location);
  const mark = () => history.replaceState({ ...history.state, [marker]: index }, '');
  mark();
  const onPop = () => {
    const target = route(location), next = indexOf();
    if (target === current) {
      // A native fragment (e.g. the skip link), or the return trip after Cancel.
      if (next === null) { index++; mark(); } else index = next;
      return;
    }
    if (next === null) { location.reload(); return; } // Unmanaged history: use the normal document/session gate.
    if (!mayLeave()) { history.go(index - next); return; }
    index = next; current = target;
    changed(current, 'pop');
  };
  const onHash = () => { if (route(location) === current && indexOf() === null) { index++; mark(); } };
  w.addEventListener('popstate', onPop);
  w.addEventListener('hashchange', onHash);
  return {
    click(event: MouseEvent) {
      const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      const to = anchor && staffDestination(event, anchor, new URL(location.href));
      if (!to) return false;
      event.preventDefault();
      if (route(to) === current) return true;
      if (!mayLeave()) return false;
      history.pushState({ [marker]: ++index }, '', to.href);
      current = route(to); changed(current, 'push');
      return true;
    },
    // Canonicalize /new after save without unmounting its editor or erasing the index.
    replaceAddress(path: string) {
      history.replaceState(history.state, '', path);
      current = route(location);
    },
    dispose() {
      w.removeEventListener('popstate', onPop);
      w.removeEventListener('hashchange', onHash);
    }
  };
}
