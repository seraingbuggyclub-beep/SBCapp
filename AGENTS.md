<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Règles UI & Anti-Slop (SBC App)

- **Interdiction stricte des émojis Unicode dans le code UI (`src/`) :** Ne jamais utiliser d'émojis Unicode natifs (ex: `📍`, `🏁`, `🏆`, `🎉`, `🤝`, `✅`, `❌`, `⚠️`, `🔴`, `🟢`, `🔄`, `💡`) dans les composants React, pages, labels, boutons, toasts, logs visibles ou `<option>`. Utiliser systématiquement des icônes vectorielles monochromes **Lucide React** (`lucide-react`), des pastilles CSS (`rounded-full`) pour les indicateurs de statut, ou du texte sobre.
