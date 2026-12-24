# AIPrivateSearch Contributing Guide

**Version**: 22.36

---

## Development Setup

### Prerequisites
- macOS 12+
- Node.js 22 or later (installed via **aiprivatesearch.app** → Install/Update, or manually)
- Ollama at `/Users/Shared/AIPrivateSearch/ollama`
- Git with SSH or HTTPS access to GitHub

### First-time setup
```bash
cd /Users/Shared/repos/AIPrivateSearch/repo/aiprivatesearch
npm install
./setup-hooks.sh    # install pre-commit ESLint + security hooks
npm start
```

---

## Branch Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Production — all releases tagged here |
| Feature branches | `feature/description` — new features |
| Fix branches | `fix/description` — bug fixes |

All changes go through a feature/fix branch and are merged to `main` via commit. There is no PR process for the core team — commit directly to `main` after testing.

---

## Release Process

Use the `release` command in chat:

```
release        # minor bump: 22.00 → 22.01
release 23     # major bump: → 23.00
```

The release updates the version in four places:
1. `README.md` (the `**Version**:` line)
2. root `package.json`
3. `server/s01_server-first-app/package.json`
4. `client/c01_client-first-app/shared/footer.html` (the `app-version` span)

It then syncs from the installed app into the repo with rsync:
- `/Users/Shared/AIPrivateSearch/sources/` → `sources/`
- `/Users/Shared/AIPrivateSearch/data/` → `data/`
- `/Users/Shared/AIPrivateSearch/config/` → `client/c01_client-first-app/config/`

Then commit and push manually (the commit runs the pre-commit checks described below):
```bash
git add -A
git commit -m "v22.01: description of changes"
git push origin HEAD:main
```

Add an entry to `sys-aips-changelog.md` with each release. See `sys-aips-deployment.md` for full release details.

---

## Code Standards

### Language and modules
- Backend: Node.js ES modules (`.mjs`) — use `import/export`, not `require`
- Frontend: Vanilla JS — no frameworks, no build step
- No TypeScript — keep it simple and accessible

### File naming
- Server files: `camelCase.mjs`
- Client files: `kebab-case.js`
- Documentation: `sys-aips-kebab-case.md`
- Config files: `kebab-case.json`

### Style
- 2-space indentation
- Single quotes for strings
- Semicolons required
- Match the style of the file you're editing

---

## Security Rules (Enforced by ESLint)

### Never do this
```javascript
// ❌ Direct DOM injection
element.innerHTML = userInput;
document.write(userInput);

// ❌ Direct SQL string concatenation
const query = `SELECT * FROM users WHERE name = '${userInput}'`;

// ❌ Direct path concatenation
const filePath = basePath + '/' + userInput;

// ❌ Wildcard imports
import * from './module.js';

// ❌ Exposing internal errors to client
res.status(500).json({ error: error.stack });
```

### Always do this
```javascript
// ✅ Safe DOM manipulation
element.textContent = userInput;
element.setAttribute('data-value', userInput);

// ✅ Parameterized queries
const query = 'SELECT * FROM users WHERE name = ?';
db.query(query, [userInput]);

// ✅ Path validation
const resolved = path.resolve(allowedBase, userInput);
if (!resolved.startsWith(path.resolve(allowedBase))) {
  throw new Error('Path traversal detected');
}

// ✅ Explicit imports
import { specificFunction } from './module.js';

// ✅ Safe error responses
logger.error('Internal error:', error);
res.status(500).json({ error: 'Internal server error' });
```

---

## Pre-commit Hooks

`./setup-hooks.sh` installs `.git/hooks/pre-commit`. On every commit it runs:

1. **ESLint** (`security/lint.sh`) on `client/` and `server/` with `security/eslint.security.config.mjs`
2. **Banned patterns** (`security/security-check.sh`), searched in `client/c01_client-first-app/*.js|*.mjs`: `innerHTML.*=`, `document.write`, `eval(`, `new Function`, `.html(`
3. **ESLint security scan** of the client files, with `no-eval`, `no-implied-eval` and `no-new-func` as errors
4. **Secrets check**: flags any `.js`/`.mjs` line (outside `node_modules`) matching `password.*=.*['"]`, `api_key.*=.*['"]`, `secret.*=.*['"]`, or a quoted string containing `secret`. This also flags harmless lines such as a variable named `password` assigned a string literal; rename the variable or reword the line rather than bypassing the check.

```bash
# Run manually
npm run lint                   # ESLint with the security config
npm run lint:security          # same config
bash security/security-check.sh
```

If the hook blocks your commit, fix the reported problems before committing. Do not bypass hooks with `--no-verify`. `security/eslint.security.config.mjs` currently emits 2 harmless warnings (tracked in `sys-aips-todo.md`).

---

## Adding a New Search Method

1. Create `server/s01_server-first-app/lib/search/YourSearch.mjs`
2. Add route handler in `server/s01_server-first-app/routes/multiSearch.mjs`
3. Register the method in the methods list endpoint
4. Add it to `client/c01_client-first-app/config/search-types.json` (classic Search page dropdown) and a `case` in `shared/utils/searchManager.js` `executeSearch`
5. Handle results in `client/c01_client-first-app/shared/utils/commonResultFormatter.js`
6. Decide if it belongs on Exact Search, AI Search, or both — add it to `EXACT_METHODS` in `exact-search.js` and/or `AI_METHODS` in `ai-search.js` (and the page's checkbox list)

---

## Adding a New Config Option

1. Add to `app.json` in `/Users/Shared/AIPrivateSearch/config/` (parent — this is what the app reads)
2. The release process will sync parent config → repo
3. Add to `Start App` config sync if it needs to reach remote Macs
4. Document in `sys-aips-architecture.md`

---

## Adding a New Page

1. Copy `_template-page.html` if one exists, or copy the closest existing page
2. Include `shared/header.html` and `shared/footer.html` via `#header-placeholder` and `#footer-placeholder`
3. Load `shared/utils/apiConfig.js` **first**, before any other script. It sets `window.API_BASE_URL`; a page without it has no backend URL and its API calls and dropdowns fail (v21.98 fixed 12 pages that lacked it). Do not add `localhost:<port>` fallbacks
4. Load `shared/common.js` — this handles auth, header/footer injection, tier access
5. Add menu entry to `shared/header.html` and `index.html` (both have hardcoded nav)
6. Add CSS class to `tier-access.json` `cssShow` arrays for appropriate user types (both repo and parent config)

---

## Commit Message Format

```
vX.XX: Short description of what changed

# Examples:
v22.00: Tester access decided at login from the tester email
v21.99: Search page drops Auto/Advanced toggle
```

For non-release commits during development:
```
fix: description of bug fix
feat: description of new feature
docs: documentation updates
refactor: code cleanup with no behavior change
```

---

## Code Review Checklist

Before committing:
- [ ] No `innerHTML` with user data
- [ ] All user inputs sanitized
- [ ] Error handling implemented — no stack traces to client
- [ ] Path validation on any file operations
- [ ] No hardcoded secrets, ports, or URLs (use config/env)
- [ ] `npm run lint` passes with no errors
- [ ] Every new page loads `shared/utils/apiConfig.js` first
- [ ] Tested locally on both search pages
- [ ] Version bumped if this is a release

---

## Documentation Standards

- New system docs go in `docs/system-documentation/`
- Filename format: `sys-aips-kebab-case.md`
- All lowercase filenames
- Update `sys-aips-changelog.md` and `sys-aips-todo.md` with each release
- Keep `sys-aips-architecture.md` current when adding new components
