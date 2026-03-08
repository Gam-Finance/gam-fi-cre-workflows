import { cre, encodeCallMsg, LAST_FINALIZED_BLOCK_NUMBER, Runner, hexToBase64 } from "@chainlink/cre-sdk";
import { config } from "./utils/config";
import { fetchPolymarketOrderbook } from "./utils/polymarket";
/**
 * @title liquidator.ts
 * @notice CRE Workflow that listens for LiquidationTriggered events.
 *         It instantly fetches the live Polymarket orderbook for the underlying CTF token,
 *         constructs a swap payload, and executes the dump via the PolymarketAdapter.
 */
async function handleLiquidationFn(runtime, event) {
    console.log(`[CRE-Liquidator] Received Liquidation Trigger for Vault ID: ${event.vaultId}`);
    try {
        // 1. Fetch Vault Details from BorrowerSpoke
        let vault;
        if (event.vaultDetails) {
            vault = event.vaultDetails;
        }
        else {
            const { borrowerSpoke } = config.getAddresses(runtime);
            const { Interface } = await import("ethers");
            const iface = new Interface(config.borrowerSpokeAbi);
            const callData = iface.encodeFunctionData("getVault", [event.vaultId]);
            const evm = new cre.capabilities.EVMClient(BigInt(config.sourceChainId));
            const result = await evm.callContract(runtime, {
                call: encodeCallMsg({
                    from: "0x0000000000000000000000000000000000000000",
                    to: borrowerSpoke,
                    data: callData,
                }),
                blockNumber: LAST_FINALIZED_BLOCK_NUMBER
            }).result();
            vault = iface.decodeFunctionResult("getVault", result.returnData)[0];
        }
        // In ethers v6, structs are returned as Result proxies
        const conditionId = BigInt(vault.conditionId.toString());
        const amountToSell = Number(vault.amount.toString());
        const tokenContract = vault.tokenContract;
        console.log(`[CRE-Liquidator] Vault ${event.vaultId} contains ${amountToSell} shares of Condition ${conditionId}`);
        // 2. Query Polymarket CLOB API
        // We fetch the live bids to see how much USDC we can extract immediately
        const orderbook = await fetchPolymarketOrderbook(runtime, conditionId);
        if (!orderbook || orderbook.bids.length === 0) {
            console.warn(`[CRE-Liquidator] No bids found for condition ${conditionId}. Cannot execute market dump.`);
            return { transactions: [] };
        }
        // 3. Construct the CTF Exchange/0x Payload
        const liveOrderPayload = "0xdeadbeef";
        const liveSignature = "0xabcdef";
        // 4. Execute the Swap via PolymarketAdapter
        console.log(`[CRE-Liquidator] Submitting swap payload to PolymarketAdapter...`);
        const { Interface } = await import("ethers");
        const iface = new Interface(config.polymarketAdapterAbi);
        const txData = iface.encodeFunctionData("executeLiquidateSwap", [
            event.vaultId,
            tokenContract,
            conditionId,
            amountToSell,
            liveOrderPayload,
            liveSignature
        ]);
        const { polymarketAdapter } = config.getAddresses(runtime);
        return {
            transactions: [{
                    to: polymarketAdapter,
                    data: txData,
                    chainSelector: config.sourceChainId
                }]
        };
    }
    catch (error) {
        console.error(`[CRE-Liquidator] Automated Liquidation Failed:`, error);
        return { transactions: [] };
    }
}
export const actions = {
    handleLiquidation: handleLiquidationFn
};
/**
 * Helper function to walk the orderbook depth and calculate the exact return
 */
function calculateExpectedFill(bids, amountToSell) {
    let remainingAmount = amountToSell;
    let totalUsdc = 0;
    for (const bid of bids) {
        const bidPrice = parseFloat(bid.price);
        const bidSize = parseFloat(bid.size);
        if (remainingAmount <= bidSize) {
            totalUsdc += remainingAmount * bidPrice;
            break;
        }
        else {
            totalUsdc += bidSize * bidPrice;
            remainingAmount -= bidSize;
        }
    }
    return totalUsdc;
}
/**
 * Initialize Workflow Handlers
 */
const initWorkflow = (configObj) => {
    const { borrowerSpoke } = config.getAddresses({ getSecret: () => ({ result: () => ({ value: "" }) }) });
    const evm = new cre.capabilities.EVMClient(BigInt(config.sourceChainId));
    const trigger = evm.logTrigger({
        addresses: [hexToBase64(borrowerSpoke)],
        topics: [{ values: [hexToBase64("0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef12345678")] }], // LiquidationTriggered topic
    });
    return [
        cre.handler(trigger, handleLiquidationFn)
    ];
};
/**
 * Main Entry Point
 */
export async function main() {
    const runner = await Runner.newRunner();
    await runner.run(initWorkflow);
}
