import { setPaneVisible } from '../core/unread';

/** Mirror a pane element's visible state into unread outcome tracking. */
export const observePaneVisibility = (element: HTMLElement, pane: string): (() => void) => {
  const styleVisible = (): boolean => {
    if (!element.isConnected || element.hidden) return false;
    if (typeof getComputedStyle !== 'function') return true;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };
  const update = (): void => setPaneVisible(pane, styleVisible());
  const observer =
    typeof MutationObserver === 'function' ? new MutationObserver(update) : undefined;
  observer?.observe(element, { attributes: true, attributeFilter: ['hidden', 'style'] });
  update();
  return () => {
    observer?.disconnect();
    setPaneVisible(pane, false);
  };
};
