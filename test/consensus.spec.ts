import { Consensus, AIValuationResult } from "../src/utils/consensus";

describe("Consensus Utilities", () => {
  describe("medianAggregation", () => {
    it("should calculate the median of an odd number of items", () => {
      const values = [10n, 50n, 30n];
      // Sorted: 10, 30, 50 -> Median: 30
      expect(Consensus.medianAggregation(values)).toBe(30n);
    });

    it("should calculate the median of an even number of items", () => {
      const values = [10n, 50n, 30n, 40n];
      // Sorted: 10, 30, 40, 50 -> Median: (30 + 40) / 2 = 35
      expect(Consensus.medianAggregation(values)).toBe(35n);
    });

    it("should handle large BigInt values correctly", () => {
      const v1 = 1000000000000000000n; // 1.0 WAD
      const v2 = 1500000000000000000n; // 1.5 WAD
      const v3 = 1200000000000000000n; // 1.2 WAD
      expect(Consensus.medianAggregation([v1, v2, v3])).toBe(v3);
    });

    it("should return 0 for an empty array", () => {
      expect(Consensus.medianAggregation([])).toBe(0n);
    });
  });

  describe("aggregateRiskReports", () => {
    it("should find the mode category and median numericals", () => {
      const reports: AIValuationResult["riskReport"][] = [
        { category: "Moderate", riskPremium: 5n, confidence: 80, stalenessFactor: 1, warnings: ["A"], marketSentiment: "Neutral", sentimentScore: 50 },
        { category: "High", riskPremium: 10n, confidence: 90, stalenessFactor: 1, warnings: ["B"], marketSentiment: "Bearish", sentimentScore: 20 },
        { category: "High", riskPremium: 15n, confidence: 70, stalenessFactor: 2, warnings: ["C"], marketSentiment: "Bearish", sentimentScore: 30 },
      ];

      const aggregated = Consensus.aggregateRiskReports(reports);

      // Mode of ["Moderate", "High", "High"] -> "High"
      expect(aggregated.category).toBe("High");
      // Median of [5, 10, 15] -> 10
      expect(aggregated.riskPremium).toBe(10n);
      // Average of [80, 90, 70] -> 80
      expect(aggregated.confidence).toBe(80);
      // Average of [1, 1, 2] -> 1.333
      expect(aggregated.stalenessFactor).toBeCloseTo(1.333, 2);
      // Warnings union
      expect(aggregated.warnings).toEqual(expect.arrayContaining(["A", "B", "C"]));
    });
  });

  describe("calculateLoan", () => {
    it("should properly calculate loan amount based on collateral and LTV at WAD scale", () => {
      const collateralValue = 2000000000000000000n; // 2.0 WAD
      const ltv = 500000000000000000n; // 0.5 WAD (50%)
      
      const loan = Consensus.calculateLoan(collateralValue, ltv);
      
      // Expected: 2.0 * 0.5 = 1.0 WAD
      expect(loan).toBe(1000000000000000000n);
    });
  });
});
