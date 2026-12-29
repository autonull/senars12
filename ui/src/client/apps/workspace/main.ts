import '../../styles/theme.css';
import { connect, setCapability } from '../../kernel/index';

// The surfaces the workspace grid mounts (each self-registers on import).
import '../../components/notebook-surface';
import '../../components/console-surface';
import '../../components/renderers/graph-surface';
import '../../components/renderers/graph';
import '../../components/renderers/graph3d';
import '../../components/renderers/notebook';

import '../../components/s-app-shell';
import './workspace-app';

// The Workspace is the reasoning IDE: Narsese in the composer must reach the
// engine, not wait for an LM. (The client-wide default stays language-only.)
setCapability('reasoning', true);
connect();
