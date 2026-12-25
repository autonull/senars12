export type WorkspaceId = 'work' | 'knowledge' | 'operate';

export interface WorkspaceDescriptor {
  readonly id: WorkspaceId;
  readonly label: string;
  readonly apps: readonly string[];
  readonly defaultApp: string;
}

export const WORKSPACES: readonly WorkspaceDescriptor[] = [
  { id: 'work', label: 'Work', apps: ['ask', 'hud'], defaultApp: 'ask' },
  { id: 'knowledge', label: 'Knowledge', apps: ['explore', 'goals', 'notebook'], defaultApp: 'explore' },
  { id: 'operate', label: 'Operate', apps: ['console', 'studio', 'lab'], defaultApp: 'console' },
];

const APP_TO_WORKSPACE = new Map<string, WorkspaceId>(
  WORKSPACES.flatMap((workspace) => workspace.apps.map((app) => [app, workspace.id]))
);

/** Root `/` and legacy HUD map to Work; unknown apps default to Work. */
export const workspaceForApp = (appId?: string): WorkspaceId =>
  appId ? (APP_TO_WORKSPACE.get(appId) ?? 'work') : 'work';

export const workspaceAppFor = (workspace: WorkspaceId, currentApp?: string): string => {
  const descriptor = WORKSPACES.find((w) => w.id === workspace);
  if (!descriptor) return 'ask';
  if (currentApp && descriptor.apps.includes(currentApp)) return currentApp;
  return descriptor.defaultApp;
};

/** URL of the target workspace, preserving the current shared-focus hash. */
export const workspaceHref = (workspace: WorkspaceId, currentApp?: string): string => {
  const app = workspaceAppFor(workspace, currentApp);
  const hash = typeof location !== 'undefined' ? location.hash : '';
  return `/apps/${app}/${hash}`;
};
