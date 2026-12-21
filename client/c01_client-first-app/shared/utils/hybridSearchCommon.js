// Common Hybrid Search functionality for the search pages

window.hybridSearchCommon = {
    // Perform Hybrid Search combining keyword and semantic methods.
    // When a model is supplied, the server runs a RAG generation step over the
    // reranked results and returns a grounded answer plus fullPrompt.
    async performHybridSearch(query, collection, topK = 5, extraOptions = {}) {
        const startTime = Date.now();

        try {
            const options = {
                collection,
                topK,
                ...(extraOptions.model !== undefined && { model: extraOptions.model }),
                ...(extraOptions.temperature !== undefined && { temperature: extraOptions.temperature }),
                ...(extraOptions.contextSize !== undefined && { contextSize: extraOptions.contextSize }),
                ...(extraOptions.tokenLimit !== undefined && { tokenLimit: extraOptions.tokenLimit }),
                ...(extraOptions.score === true && { score: true, scoreModel: extraOptions.scoreModel })
            };
            const response = await window.csrfManager.fetch(`${window.API_BASE_URL}/api/multi-search/hybrid-search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query, options })
            });

            const data = await response.json();
            return {
                results: data.results || [],
                time: Date.now() - startTime,
                method: 'hybrid-search',
                ...(data.fullPrompt && { fullPrompt: data.fullPrompt }),
                ...(data.scores && { scores: data.scores }),
                ...(data.scoringError && { scoringError: data.scoringError })
            };
        } catch (error) {
            console.error('Hybrid Search error:', error);
            return { results: [], time: Date.now() - startTime, method: 'hybrid-search' };
        }
    },

    // Convert Hybrid Search results to search page format
    convertToSearchPageFormat(searchResult, collection) {
        if (!searchResult.results || searchResult.results.length === 0) {
            return {
                response: 'No relevant documents found using Hybrid Search.',
                searchType: 'hybrid',
                collection
            };
        }

        // Format results as markdown (no numeric match score is shown)
        const responseText = searchResult.results.map((result, index) => {
            const title = result.title || `Result ${index + 1}`;
            let formattedResult = `**Result ${index + 1}: ${title}**\n`;
            formattedResult += `${result.excerpt}`;
            
            return formattedResult;
        }).join('\n\n---\n\n');

        return {
            response: responseText,
            searchType: 'hybrid',
            collection,
            results: searchResult.results
        };
    }
};