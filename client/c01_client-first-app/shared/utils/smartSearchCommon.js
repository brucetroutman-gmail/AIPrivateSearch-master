// Common Smart Search (vector search) functionality for the search pages

window.smartSearchCommon = {
    // Perform Smart Search using vector similarity
    async performSmartSearch(query, collection, topK = 5) {
        const startTime = Date.now();
        
        try {
            const response = await window.csrfManager.fetch(`${window.API_BASE_URL}/api/multi-search/smart-search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query, options: { collection, topK } })
            });
            
            const data = await response.json();
            return { 
                results: data.results || [], 
                time: Date.now() - startTime, 
                method: 'smart-search' 
            };
        } catch (error) {
            console.error('Smart Search error:', error);
            return { results: [], time: Date.now() - startTime, method: 'smart-search' };
        }
    },

    // Convert Smart Search results to search page format
    convertToSearchPageFormat(searchResult, collection) {
        if (!searchResult.results || searchResult.results.length === 0) {
            return {
                response: 'No relevant documents found using Smart Search.',
                searchType: 'smart-search',
                collection
            };
        }

        // Format results as markdown with a short "why it matched" line (no numeric score)
        const responseText = searchResult.results.map((result, index) => {
            const title = result.title || `Result ${index + 1}`;
            
            // The server sends "<why it matched><br><br><excerpt>..."
            let relevanceExplanation = '';
            let cleanExcerpt = result.excerpt;
            const parts = String(result.excerpt || '').split('<br><br>');
            if (parts.length >= 2) {
                relevanceExplanation = parts[0].replace(/<[^>]*>/g, ''); // Strip HTML tags
                cleanExcerpt = parts.slice(1).join('\n\n');
            }
            
            let formattedResult = `**Result ${index + 1}: ${title}**\n`;
            if (relevanceExplanation) {
                formattedResult += `${relevanceExplanation}\n\n`;
            }
            formattedResult += `${cleanExcerpt}`;
            
            return formattedResult;
        }).join('\n\n---\n\n');

        return {
            response: responseText,
            searchType: 'smart-search',
            collection,
            results: searchResult.results
        };
    }
};