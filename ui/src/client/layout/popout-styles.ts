import dockviewCss from 'dockview-core/dist/styles/dockview.css?inline';
import layoutCss from '../styles/layout-host.css?inline';

/** Shared layout stylesheet: used inside the layout host shadow root and pop-outs. */
export const LAYOUT_HOST_CSS = `${dockviewCss}\n${layoutCss}`;

/** Copy workspace tokens, chrome stylesheet and custom CSS into a same-origin pop-out. */
export const copyWorkspaceChromeToPopout = (target: Document): void => {
  const source = document;
  if (!target || target === source) return;
  for (const style of source.querySelectorAll('style, link[rel="stylesheet"]')) {
    target.head.appendChild(style.cloneNode(true));
  }
  if (!target.head.querySelector('style[data-workspace-layout]')) {
    const layoutStyle = target.createElement('style');
    layoutStyle.dataset.workspaceLayout = '';
    layoutStyle.textContent = LAYOUT_HOST_CSS;
    target.head.appendChild(layoutStyle);
  }
  const theme = source.documentElement.dataset.theme;
  if (theme) target.documentElement.dataset.theme = theme;
  const density = source.documentElement.dataset.density;
  if (density) target.documentElement.dataset.density = density;
  const customCss = source.getElementById('workspace-custom-css');
  if (customCss && !target.getElementById('workspace-custom-css')) {
    target.head.appendChild(customCss.cloneNode(true));
  }
};
