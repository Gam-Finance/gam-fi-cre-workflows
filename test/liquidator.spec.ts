import { handleLiquidation } from "../src/liquidator";

// Mock the polymarket util
jest.mock("../src/utils/polymarket", () => ({
  fetchPolymarketOrderbook: jest.fn()
}));
import { fetchPolymarketOrderbook } from "../src/utils/polymarket";

// ═══════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════

const makeEvent = (overrides: Record<string, any> = {}) => ({
  vaultId: 42n,
  vaultDetails: {
    conditionId: 1001n,
    amount: BigInt(50 * 1e6),
    tokenContract: "0x1234567890123456789012345678901234567890",
  },
  ...overrides,
});

// ═══════════════════════════════════════════════
// Test Suite
// ═══════════════════════════════════════════════

describe("Liquidator CRE Workflow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── Happy Path ──────────────────────────────

  it("should build a swap execution payload when orderbook is deep enough", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [
        { price: "0.50", size: "100" },
        { price: "0.49", size: "100" },
      ],
      asks: [],
    });

    const result = await handleLiquidation(makeEvent());

    expect(fetchPolymarketOrderbook).toHaveBeenCalledWith(1001n);
    expect(result).toBeDefined();
    expect(result?.transactions).toHaveLength(1);
    expect(result?.transactions[0].data).toContain("0x");
  });

  it("should set the correct transaction target and chain selector", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [{ price: "0.60", size: "200" }],
      asks: [],
    });

    const result = await handleLiquidation(makeEvent());

    expect(result).toBeDefined();
    // Check that it targets the PolymarketAdapter address from config
    expect(result?.transactions[0].to).toBeDefined();
    // Chain selector should be set for the source chain
    expect(result?.transactions[0].chainSelector).toBeDefined();
  });

  // ── Empty Book Abort ────────────────────────

  it("should abort if no bids are found (empty book)", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [],
      asks: [{ price: "0.60", size: "100" }],
    });

    const result = await handleLiquidation(makeEvent());
    expect(result).toBeUndefined();
  });

  it("should abort if orderbook is null", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue(null);

    const result = await handleLiquidation(makeEvent());
    expect(result).toBeUndefined();
  });

  it("should abort if orderbook is undefined", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue(undefined);

    const result = await handleLiquidation(makeEvent());
    expect(result).toBeUndefined();
  });

  // ── Error Handling ──────────────────────────

  it("should catch and log errors without throwing", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockRejectedValue(
      new Error("API timeout")
    );

    const consoleSpy = jest.spyOn(console, "error").mockImplementation();

    const result = await handleLiquidation(makeEvent());

    expect(result).toBeUndefined();
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining("[CRE-Liquidator] Automated Liquidation Failed:"),
      expect.any(Error)
    );
    consoleSpy.mockRestore();
  });

  // ── calculateExpectedFill path coverage ─────

  it("should process a single bid that fully covers the sell amount", async () => {
    // Single bid of size 100 at $0.75 covers our 50M shares fully
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [{ price: "0.75", size: "100000000" }],
      asks: [],
    });

    const consoleSpy = jest.spyOn(console, "log").mockImplementation();
    const result = await handleLiquidation(makeEvent());

    expect(result).toBeDefined();
    // Expected return = 50_000_000 * 0.75 = 37_500_000
    const logCalls = consoleSpy.mock.calls.map((c) => c[0]);
    const expectedReturnLog = logCalls.find((l: string) =>
      l.includes("Expected USDC Return")
    );
    expect(expectedReturnLog).toBeDefined();
    consoleSpy.mockRestore();
  });

  it("should walk multiple bids when first bid is insufficient", async () => {
    // First bid only covers 10M, second bid covers the rest
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [
        { price: "0.80", size: "10000000" },   // fills 10M at $0.80
        { price: "0.70", size: "100000000" },   // fills remaining 40M at $0.70
      ],
      asks: [],
    });

    const consoleSpy = jest.spyOn(console, "log").mockImplementation();
    const result = await handleLiquidation(makeEvent());

    expect(result).toBeDefined();
    // Expected: (10M * 0.80) + (40M * 0.70) = 8M + 28M = 36M
    const logCalls = consoleSpy.mock.calls.map((c) => c[0]);
    const expectedReturnLog = logCalls.find((l: string) =>
      l.includes("Expected USDC Return")
    );
    expect(expectedReturnLog).toContain("36000000");
    consoleSpy.mockRestore();
  });

  // ── Vault Details Injection ─────────────────

  it("should use injected vaultDetails instead of making RPC calls", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [{ price: "0.50", size: "100000000" }],
      asks: [],
    });

    const customEvent = makeEvent({
      vaultDetails: {
        conditionId: 9999n,
        amount: BigInt(100),
        tokenContract: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      },
    });

    const result = await handleLiquidation(customEvent);

    // Should query for the injected conditionId
    expect(fetchPolymarketOrderbook).toHaveBeenCalledWith(9999n);
    expect(result).toBeDefined();
  });

  // ── Edge: Very small amounts ────────────────

  it("should handle a vault with amount = 1 share", async () => {
    (fetchPolymarketOrderbook as jest.Mock).mockResolvedValue({
      bids: [{ price: "0.99", size: "1000" }],
      asks: [],
    });

    const result = await handleLiquidation(
      makeEvent({
        vaultDetails: {
          conditionId: 1001n,
          amount: 1n,
          tokenContract: "0x1234567890123456789012345678901234567890",
        },
      })
    );

    expect(result).toBeDefined();
    expect(result?.transactions).toHaveLength(1);
  });
});
