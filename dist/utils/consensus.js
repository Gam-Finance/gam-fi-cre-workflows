/**
 * Types and interfaces for BFT Consensus logic in CRE workflows
 */
/**
 * Consensus utilities for aggregating AI oracle reports across DON nodes
 */
export class Consensus {
    // 18 decimals WAD representation (1.0e18)
    static WAD = 10n ** 18n;
    /**
     * Helper to execute a median aggregation on BigNumber arrays.
     * Useful for numerical values like alpha, probabilities, and values.
     */
    static medianAggregation(values) {
        if (values.length === 0)
            return 0n;
        // Sort ascending
        const sorted = [...values].sort((a, b) => {
            if (a < b)
                return -1;
            if (a > b)
                return 1;
            return 0;
        });
        const mid = Math.floor(sorted.length / 2);
        if (sorted.length % 2 === 0) {
            // Even length: average of the two middle elements
            return (sorted[mid - 1] + sorted[mid]) / 2n;
        }
        else {
            // Odd length: middle element
            return sorted[mid];
        }
    }
    /**
     * Aggregates structured risk reports.
     * Node outputs are compared field-by-field.
     */
    static aggregateRiskReports(reports) {
        if (reports.length === 0)
            throw new Error("No reports to aggregate");
        // For strings/categories, take the mode (most common)
        const categoryCounts = {};
        for (const r of reports) {
            categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
        }
        const modeCategory = Object.keys(categoryCounts).reduce((a, b) => categoryCounts[a] > categoryCounts[b] ? a : b);
        // For numericals inside the report, take the median
        const premiumMedian = this.medianAggregation(reports.map(r => r.riskPremium));
        // Average for confidence scores and staleness factors
        const avgConfidence = reports.reduce((acc, r) => acc + r.confidence, 0) / reports.length;
        const avgStaleness = reports.reduce((acc, r) => acc + r.stalenessFactor, 0) / reports.length;
        // Union of all warnings
        const allWarnings = new Set();
        reports.forEach(r => r.warnings.forEach(w => allWarnings.add(w)));
        // Aggregate Sentiment
        const sentimentCounts = {};
        for (const r of reports) {
            sentimentCounts[r.marketSentiment] = (sentimentCounts[r.marketSentiment] || 0) + 1;
        }
        const modeSentiment = Object.keys(sentimentCounts).reduce((a, b) => sentimentCounts[a] > sentimentCounts[b] ? a : b);
        const scoreMedian = reports.reduce((acc, r) => acc + r.sentimentScore, 0) / reports.length;
        return {
            category: modeCategory,
            riskPremium: premiumMedian,
            confidence: avgConfidence,
            stalenessFactor: avgStaleness,
            warnings: Array.from(allWarnings),
            marketSentiment: modeSentiment,
            sentimentScore: scoreMedian
        };
    }
    /**
     * Computes the final loan amount given a collateral value and an LTV ratio
     * Both inputs and output are in WAD (18 decimals)
     */
    static calculateLoan(collateralValue, requestedLTV) {
        // collateralValue * requestedLTV / WAD
        return (collateralValue * requestedLTV) / this.WAD;
    }
}
