// Common response display functionality for the search pages

window.responseDisplayCommon = {
    // Methods that show an elapsed-time line under their results (the AI-backed methods).
    ELAPSED_METHODS: ['ai-document-chat', 'hybrid-search', 'ai-direct', 'smart-search', 'vector'],

    // Render search results using multi-mode format, then add the elapsed-time line.
    // searchResult.time is the milliseconds measured by searchManager (same value as the
    // performance table's TIME column).
    renderSearchResults(container, searchResult, collection = null) {
        this.renderSearchResultsBody(container, searchResult, collection);
        if (searchResult && Number.isFinite(searchResult.time) &&
            this.ELAPSED_METHODS.includes(searchResult.method)) {
            const elapsed = document.createElement('div');
            elapsed.className = 'search-elapsed-time';
            elapsed.style.cssText = 'margin-top:0.75rem;font-size:0.85rem;color:var(--text-color);';
            elapsed.textContent = `\u23F1 Elapsed time: ${(searchResult.time / 1000).toFixed(1)}s`;
            container.appendChild(elapsed);
        }
        if (searchResult && (searchResult.scores || searchResult.scoringError)) {
            const line = document.createElement('div');
            line.className = 'search-score-line';
            line.style.cssText = 'margin-top:0.25rem;font-size:0.85rem;color:var(--text-color);';
            if (searchResult.scoringError) {
                line.classList.add('search-error');
                line.textContent = `Score: ${searchResult.scoringError}`;
            } else {
                line.textContent = `Score: ${Math.round(searchResult.scores.total)}% (recorded for model ranking)`;
            }
            container.appendChild(line);
        }
    },

    renderSearchResultsBody(container, searchResult, collection = null) {
        if (searchResult && searchResult.error) {
            const errorDiv = document.createElement('div');
            errorDiv.className = 'no-results search-error';
            errorDiv.textContent = `Search failed: ${searchResult.error}`;
            container.textContent = '';
            container.appendChild(errorDiv);
            return;
        }
        if (!searchResult.results || searchResult.results.length === 0) {
            const noResultsDiv = document.createElement('div');
            noResultsDiv.className = 'no-results';
            noResultsDiv.textContent = 'No results found';
            container.textContent = '';
            container.appendChild(noResultsDiv);
            return;
        }
        
        container.textContent = '';
        
        // Use existing formatters for specific search types
        if (searchResult.method === 'line-search') {
            const formattedElement = window.lineSearchFormatter.formatLineSearchResults(searchResult.results, collection);
            container.appendChild(formattedElement);
            return;
        }
        
        if (searchResult.method === 'document-search') {
            const formattedElement = window.documentSearchCommon.formatDocumentSearchResults(searchResult.results, collection);
            container.appendChild(formattedElement);
            return;
        }
        
        // AI Document Chat and Hybrid Search (RAG) — render as a full answer, not a result card.
        // Both return a single generated answer as results[0].excerpt.
        if (searchResult.method === 'ai-document-chat' || searchResult.method === 'hybrid-search') {
            const firstResult = searchResult.results[0];
            const answerDiv = document.createElement('div');
            answerDiv.className = 'ai-chat-answer';
            const sanitizedHTML = window.lineSearchFormatter.convertMarkdownToHTML(firstResult.excerpt);
            const parser = new DOMParser();
            const doc = parser.parseFromString(sanitizedHTML, 'text/html');
            while (doc.body.firstChild) answerDiv.appendChild(doc.body.firstChild);
            container.appendChild(answerDiv);

            // Feedback buttons
            if (searchResult.feedbackToken) {
                const feedbackDiv = document.createElement('div');
                feedbackDiv.style.cssText = 'margin-top:0.75rem;display:flex;align-items:center;gap:0.5rem;font-size:0.85rem;color:var(--text-color);';

                const label = document.createElement('span');
                label.textContent = 'Was this helpful?';

                const btnStyle = 'background:none;border:1px solid var(--border-color);border-radius:4px;padding:2px 8px;cursor:pointer;font-size:1rem;';

                const thumbsUp = document.createElement('button');
                thumbsUp.className = 'feedback-btn';
                thumbsUp.dataset.token = searchResult.feedbackToken;
                thumbsUp.dataset.rating = '1';
                thumbsUp.style.cssText = btnStyle;
                thumbsUp.title = 'Good response';
                thumbsUp.textContent = '\uD83D\uDC4D';

                const thumbsDown = document.createElement('button');
                thumbsDown.className = 'feedback-btn';
                thumbsDown.dataset.token = searchResult.feedbackToken;
                thumbsDown.dataset.rating = '0';
                thumbsDown.style.cssText = btnStyle;
                thumbsDown.title = 'Poor response';
                thumbsDown.textContent = '\uD83D\uDC4E';

                const thanks = document.createElement('span');
                thanks.className = 'feedback-thanks';
                thanks.style.cssText = 'display:none;color:var(--success-color);';
                thanks.textContent = 'Thanks for your feedback!';

                feedbackDiv.appendChild(label);
                feedbackDiv.appendChild(thumbsUp);
                feedbackDiv.appendChild(thumbsDown);
                feedbackDiv.appendChild(thanks);

                // View Log button
                if (searchResult.searchLog && searchResult.searchLog.length > 0) {
                    const viewLogBtn = document.createElement('button');
                    viewLogBtn.style.cssText = 'background:none;border:1px solid var(--border-color);border-radius:4px;padding:2px 8px;cursor:pointer;font-size:0.8rem;color:var(--text-color);margin-left:0.5rem;';
                    viewLogBtn.textContent = '📋 View Log';
                    viewLogBtn.addEventListener('click', () => {
                        const logText = searchResult.searchLog.join('\n');
                        const modal = document.createElement('div');
                        modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:1000;display:flex;align-items:center;justify-content:center;';
                        const box = document.createElement('div');
                        box.style.cssText = 'background:var(--card-bg);padding:1.5rem;border-radius:8px;max-width:900px;width:95%;max-height:85vh;display:flex;flex-direction:column;gap:0.75rem;box-shadow:0 4px 20px rgba(0,0,0,0.3);';

                        const header = document.createElement('div');
                        header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
                        const title = document.createElement('h3');
                        title.style.margin = '0';
                        title.textContent = 'Search Log';
                        const closeBtn = document.createElement('button');
                        closeBtn.className = 'btn btn-secondary';
                        closeBtn.textContent = 'Close';
                        closeBtn.addEventListener('click', () => modal.remove());
                        header.appendChild(title);
                        header.appendChild(closeBtn);

                        const copyBtn = document.createElement('button');
                        copyBtn.className = 'btn btn-info';
                        copyBtn.textContent = '📋 Copy to Clipboard';
                        copyBtn.addEventListener('click', () => {
                            navigator.clipboard.writeText(logText).then(() => {
                                copyBtn.textContent = '✅ Copied!';
                                setTimeout(() => { copyBtn.textContent = '📋 Copy to Clipboard'; }, 2000);
                            });
                        });

                        const pre = document.createElement('pre');
                        pre.style.cssText = 'background:var(--input-bg);border:1px solid var(--border-color);border-radius:4px;padding:1rem;font-size:0.75rem;overflow:auto;flex:1;white-space:pre-wrap;word-break:break-word;color:var(--text-color);';
                        pre.textContent = logText;

                        box.appendChild(header);
                        box.appendChild(copyBtn);
                        box.appendChild(pre);
                        modal.appendChild(box);
                        modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
                        document.body.appendChild(modal);
                    });
                    feedbackDiv.appendChild(viewLogBtn);
                }

                [thumbsUp, thumbsDown].forEach(btn => {
                    btn.addEventListener('click', async () => {
                        const rating = parseInt(btn.dataset.rating);
                        const token = btn.dataset.token;
                        const meta = searchResult.feedbackMeta || {};
                        try {
                            await window.csrfManager.fetch(`${window.API_BASE_URL}/api/search-feedback`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ feedbackToken: token, rating, ...meta })
                            });
                        } catch (e) { /* silent — feedback is best-effort */ }
                        feedbackDiv.querySelectorAll('.feedback-btn').forEach(b => b.disabled = true);
                        thanks.style.display = 'inline';
                    });
                });
                container.appendChild(feedbackDiv);
            }
            return;
        }
        
        // Use common formatter for search types that need document links
        if (searchResult.method === 'ai-direct' || searchResult.method === 'smart-search') {
            const formattedElement = window.CommonResultFormatter.formatSearchResults(searchResult.results, {
                resultType: searchResult.method,
                showScore: true,
                defaultCollection: collection || searchResult.collection || 'unknown'
            });
            container.appendChild(formattedElement);
            return;
        }
        
        // Format other search types with consistent styling
        const totalResults = searchResult.results.length;
        const INITIAL_COUNT = 5;
        
        searchResult.results.forEach((result, index) => {
            const div = document.createElement('div');
            div.className = 'result-item';
            if (index >= INITIAL_COUNT) {
                div.classList.add('hidden-result');
                div.style.display = 'none';
            }
            
            const header = document.createElement('div');
            header.className = 'result-header';
            
            const title = document.createElement('h4');
            title.textContent = result.title;
            
            const score = document.createElement('span');
            score.className = 'score';
            score.textContent = `${Math.round(result.score * 100)}%`;
            
            header.appendChild(title);
            header.appendChild(score);
            
            const excerpt = document.createElement('div');
            excerpt.className = 'result-excerpt';
            
            // Handle markdown conversion for AI-based searches
            if (searchResult.method === 'smart-search' || searchResult.method === 'hybrid-search') {
                const sanitizedHTML = window.lineSearchFormatter.convertMarkdownToHTML(result.excerpt);
                const parser = new DOMParser();
                const doc = parser.parseFromString(sanitizedHTML, 'text/html');
                while (doc.body.firstChild) {
                    excerpt.appendChild(doc.body.firstChild);
                }
            } else {
                excerpt.textContent = result.excerpt;
            }
            
            div.appendChild(header);
            div.appendChild(excerpt);
            
            // Add metadata section (no View Document links since filenames are clickable)
            const meta = document.createElement('div');
            meta.className = 'result-meta';
            
            div.appendChild(meta);
            container.appendChild(div);
        });
        
        // Add "Show all" link if there are more results
        if (totalResults > INITIAL_COUNT) {
            const showAllLink = document.createElement('a');
            showAllLink.href = '#';
            showAllLink.className = 'show-all-results-link';
            showAllLink.textContent = `Show all ${totalResults} results`;
            showAllLink.addEventListener('click', (e) => {
                e.preventDefault();
                container.querySelectorAll('.hidden-result').forEach(item => {
                    item.classList.remove('hidden-result');
                    item.style.display = '';
                });
                showAllLink.style.display = 'none';
            });
            container.appendChild(showAllLink);
        }
    },

    // Convert search result to multi-mode format
    convertToMultiModeFormat(result, searchType) {
        if (!result.response) return { results: [], method: searchType };
        
        // Preserve feedback token and search log if present
        const feedbackToken = result.feedbackToken || null;
        const feedbackMeta = result.feedbackMeta || null;
        const searchLog = result.searchLog || null;
        
        // Parse markdown-formatted responses into result objects
        if (result.response.includes('**Result ') && result.response.includes('---')) {
            const sections = result.response.split('---').filter(s => s.trim());
            const results = sections.map((section, index) => {
                const lines = section.trim().split('\n');
                const titleLine = lines.find(line => line.startsWith('**Result '));
                
                let title = `Result ${index + 1}`;
                let source = 'AI Response';
                
                if (titleLine) {
                    const cleanTitle = titleLine.replace(/\*\*Result \d+: /, '').replace(/\*\*$/, '');
                    // Extract filename from markdown link if present
                    const linkMatch = cleanTitle.match(/\[([^\]]+)\]\(([^\)]+)\)/);
                    if (linkMatch) {
                        title = linkMatch[1]; // Link text becomes title
                        // Extract filename from URL path
                        const urlPath = linkMatch[2];
                        const pathParts = urlPath.split('/');
                        source = decodeURIComponent(pathParts[pathParts.length - 2]); // Filename before /view
                    } else {
                        title = cleanTitle;
                        source = cleanTitle; // Use title as source when no link found
                    }
                } else {
                    // Look for markdown links in the excerpt to extract document name
                    const excerpt = lines.slice(1).join('\n').trim();
                    const linkMatch = excerpt.match(/\[View Document\]\(([^\)]+)\)/);
                    if (linkMatch) {
                        const urlPath = linkMatch[1];
                        const pathParts = urlPath.split('/');
                        const filename = decodeURIComponent(pathParts[pathParts.length - 2]);
                        title = filename; // Use actual filename as title
                        source = filename;
                    }
                }
                
                let excerpt = lines.slice(1).join('\n').trim();
                // Remove markdown links from excerpt
                excerpt = excerpt.replace(/\[View Document\]\([^\)]+\)/g, '');
                
                return {
                    title,
                    excerpt,
                    score: 1.0,
                    source
                };
            });
            
            return { results, method: searchType, ...(feedbackToken && { feedbackToken, feedbackMeta }), ...(searchLog && { searchLog }) };
        }
        
        // Handle single response
        return {
            results: [{
                title: 'Response',
                excerpt: result.response,
                score: 1.0,
                source: 'AI Response'
            }],
            method: searchType,
            ...(feedbackToken && { feedbackToken, feedbackMeta }),
            ...(searchLog && { searchLog })
        };
    }
};