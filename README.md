# AIPrivateSearch

## Executive Summary

AIPrivateSearch is a local-first AI document search platform. It enables professionals and individuals to search, analyze, and interact with their private documents using AI models that run entirely on their own machine — no document data leaves the device.

**Key Features:**
- **7 Search Methods**: Exact methods (Line Search, Document Search, Document Index Cards) and AI methods (Smart Search, Hybrid Search, AI Direct, AI Document Chat)
- **Focused Search Pages**: Exact Search page (non-AI methods) and AI Search page (AI methods, with a Models checkbox list and a model recommender)
- **Flexible Model Selection**: Choose any available Ollama model for search and scoring
- **Automated Scoring**: 1-3 scale evaluation with weighted percentage scores (Accuracy 3x, Relevance 2x, Organization 1x)
- **Document Collections**: Organize and search local documents with vector similarity search; a per-collection Benchmark sets the collection's default search parameters
- **Performance Metrics**: Detailed timing and token usage statistics
- **Optional Database**: MySQL storage for test results, used only by the test-harness pages and the tester account; the app runs fully without it
- **Security**: Role-based access control, tier system, salted password hashing, loopback-only servers, ESLint security hooks

**Use Cases:**
- Private document search for medical practices, law firms, and professional services
- AI model performance comparison and benchmarking
- Response quality evaluation across different model combinations
- Family and personal document management

## How to Get Started

### Prerequisites
- **macOS** (tested on macOS 12+)
- **4GB+ RAM** available for AI models
- **Internet connection** (for initial downloads)
- **Node.js 22+** (installed automatically by the installer)
- **MySQL** is not needed; it is optional and used only by the test-harness pages

### Quick Start (2 Minutes)

#### 1. Install & Run AIPrivateSearch
1. Go to **aiprivatesearch.com**, register, and download the AIPS DMG.
2. Open the DMG and install **aiprivatesearch.app**.
3. Run **aiprivatesearch.app** and choose **Install**.

**That's it!** Running aiprivatesearch.app (Install) will:
- Install command line developer tools automatically (Xcode Command Line Tools with Git, make, etc.)
- Install Node.js automatically (if not already installed)
- Install Ollama automatically (if not already installed)
- Install Chrome browser (if not already installed)
- Start Ollama service
- Clone the repository to the correct location
- Pull required AI models automatically
- Install all dependencies
- Start both frontend and backend servers

To update later, run **aiprivatesearch.app** and choose **Update**.

#### 2. Access Application
Open the app at `http://localhost:<frontend-port>` and reach the API at `http://localhost:<backend-port>`, where the ports are set in `app.json` (`ports.frontend` / `ports.backend`).

### First Search
1. **Activate and Log In**: Use the home page to activate your licence (asks for the admin password) and log in
2. **Go to Exact Search**: For text matching, or **AI Search** for AI-powered queries
3. **Select Collection**: Choose a document collection
4. **Enter Query**: e.g. "What is the capital of France?"
5. **Enable Scoring** (AI Search): Check "Generate scores" and select score model
6. **Submit**: View results with optional accuracy, relevance, and organization scores

### Optional: Database Setup
The app does not need a database. To use the test-harness pages, add the `DB_*` variables (`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`) to `/Users/Shared/AIPrivateSearch/.env-aips`. If any are missing the server still starts and the database features are unavailable. Never commit this file.

### Document Collections (Optional)
To search your own documents:
1. Go to **Collections** and create a new collection
2. Upload documents (`.md`, `.txt`, `.pdf` and other supported formats)
3. Open the collection and click **Process Source Files** (or use Bulk Operations on the Collections page) to convert, index and embed it
4. Optionally click **Run Benchmark** to set the collection's default search parameters
5. Query your documents with any search method

### Troubleshooting
- **Port already in use**: Close Terminal windows and re-run aiprivatesearch.app
- **Folder locked**: Close VS Code and re-run aiprivatesearch.app
- **Command Line Tools**: Script automatically installs Xcode Command Line Tools. Complete dialog if prompted and wait (up to 5 minutes)
- **No scores**: Ensure score model is selected when scoring is enabled
- **No Smart Search results**: Collection needs to be embedded first (open the collection → Process Source Files)
- **Models not loading**: Script handles this automatically, wait for completion

### Next Steps
- Read the **[User Guide](docs/system-documentation/sys-aips-user-guide.md)** for a full walkthrough
- Read **[Search Methods](docs/system-documentation/sys-aips-search-methods.md)** to understand when to use each method
- Read **[Collections Guide](docs/system-documentation/sys-aips-collections.md)** to set up your own documents
- Review **[Architecture](docs/system-documentation/sys-aips-architecture.md)** for system overview
- See **[Troubleshooting](docs/system-documentation/sys-aips-troubleshooting.md)** for common issues

## Documentation

All system documentation is in `docs/system-documentation/`. Key docs:

| Doc | Description |
|-----|-------------|
| `sys-aips-executive-summary.md` | Product overview, markets, tiers |
| `sys-aips-user-guide.md` | End user walkthrough |
| `sys-aips-search-methods.md` | All 7 search methods explained |
| `sys-aips-collections.md` | Managing document collections |
| `sys-aips-scoring.md` | Scoring methodology and interpretation |
| `sys-aips-architecture.md` | System design and directory structure |
| `sys-aips-api.md` | Backend API reference |
| `sys-aips-deployment.md` | Local dev and remote Mac deployment |
| `sys-aips-security.md` | Auth, authorization, security practices |
| `sys-aips-licensing.md` | Tier system and license validation |
| `sys-aips-hipaa.md` | HIPAA and PII compliance posture |
| `sys-aips-contributing.md` | Development standards and workflow |
| `sys-aips-changelog.md` | Version history |
| `sys-aips-roadmap.md` | Product direction |
| `sys-aips-todo.md` | Active task tracking |
| `sys-aips-troubleshooting.md` | Common issues and fixes |

## Development Workflow

### Release Command
Use the **"release"** command to streamline version management:

**Minor Version Bump:**
```
release
```

**Major Version Bump:**
```
release 23
```

This command:
1. **Minor bump** (`release`): Increments version by 0.01 (e.g., 22.00 → 22.01)
2. **Major bump** (`release N`): Sets version to N.00 (e.g., `release 23` → 23.00)
3. Updates version in README.md, both package.json files, and footer.html
4. **Copies sources**: Syncs `/Users/Shared/AIPrivateSearch/sources/` to `sources/` in repo
5. **Copies data**: Syncs `/Users/Shared/AIPrivateSearch/data/` to `data/` in repo
6. **Copies config**: Syncs `/Users/Shared/AIPrivateSearch/config/` to `client/c01_client-first-app/config/` in repo
7. **Checks Git security hooks**: Verifies pre-commit hooks are installed for ESLint/security validation
8. Generates commit message in format: `vX.XX: [description of changes]`
9. **Note**: Does not automatically commit — commit manually; the pre-commit hook runs ESLint, banned-pattern and secrets checks, then `git push origin HEAD:main`

**Setup in new chat sessions:**
```
I have a 'release' command that bumps version by 0.01, or 'release N' for major version N.00
```

---

**Version**: 22.01 | **License**: [Creative Commons Attribution-NonCommercial (CC BY-NC-ND)](https://creativecommons.org/licenses/by-nc-nd/4.0/) | **Website**: AIPrivateSearch
