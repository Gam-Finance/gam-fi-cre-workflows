import { cre, encodeCallMsg, LAST_FINALIZED_BLOCK_NUMBER, Runner, hexToBase64 } from "@chainlink/cre-sdk";
import { Decoder } from "./utils/decoder";
import { generateSwarmSignature } from "./utils/security";
import { config } from "./utils/config";
import { bytesToHex } from "./utils/hex";
/**
 * Market Resolution Workflow Entry Point
 * Listens for Gnosis CTF `PayoutRedemption` events to finalize vaults
 */
async function handlerFn(runtime, trigger) {
    runtime.log("Received PayoutRedemption trigger");
    // 1. Parse the payout event
    const dataHex = "0x" + bytesToHex(trigger.data);
    const topicsHex = trigger.topics.map(t => "0x" + bytesToHex(t));
    const payoutEvent = await Decoder.decodePayoutRedemption(topicsHex, dataHex);
    runtime.log(`Market resolved! ConditionId: ${payoutEvent.conditionId.toString()}`);
    // 2. Retrieve affected vaults
    // Note: For this example, we'll assume we know the target vault ID (e.g., from the event payload or an indexing mapping)
    // that corresponds to this resolved condition. In a production state mapping, we'd query an indexer.
    const vaultId = 1n; // Demo assignment of Vault 1
    const { borrowerSpoke } = config.getAddresses(runtime);
    const chainId = BigInt(config.sourceChainId);
    try {
        const { Interface } = await import("ethers");
        const spokeIface = new Interface([
            "function getVault(uint256) view returns (tuple(address owner, uint256 conditionId, uint256 outcomeIndex, uint256 amount, uint256 loanAmount, uint256 collateralValue, uint256 healthFactor, uint64 hubChainSelector, uint256 requestedLTV, uint256 lastOracleUpdate, uint8 status))",
            "function clearDebt(uint256 vaultId, uint256 amountRepaid)"
        ]);
        const vaultQueryData = spokeIface.encodeFunctionData("getVault", [vaultId]);
        const evmClient = new cre.capabilities.EVMClient(chainId);
        const contractCallResult = evmClient.callContract(runtime, {
            call: encodeCallMsg({
                from: "0x0000000000000000000000000000000000000000",
                to: borrowerSpoke,
                data: vaultQueryData,
            }),
            blockNumber: LAST_FINALIZED_BLOCK_NUMBER,
        }).result();
        runtime.log(`EVM Query Result Executed`);
        // Decode actual struct from the on-chain response
        // @ts-ignore
        const decodedTuple = spokeIface.decodeFunctionResult("getVault", contractCallResult.returnData)[0];
        const vaultShares = BigInt(decodedTuple.amount.toString());
        const vaultDebt = BigInt(decodedTuple.loanAmount.toString());
        // Make external request to local Agent Swarm Engine
        const timestamp = Date.now().toString();
        const bodyData = {
            vaultId: vaultId.toString(),
            conditionId: payoutEvent.conditionId.toString(),
            payout: payoutEvent.payout.toString(),
            vaultShares: vaultShares.toString(),
            vaultDebt: vaultDebt.toString(),
        };
        const body = JSON.stringify(bodyData);
        const signature = await generateSwarmSignature(runtime, timestamp, body);
        const http = new cre.capabilities.HTTPClient();
        const response = await http.sendRequest(runtime, {
            url: "http://localhost:8000/evaluate", // Resolution/Verification endpoint
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-hmac-signature": signature,
                "x-hmac-timestamp": timestamp
            },
            body: body
        }).result();
        const bodyStr = new TextDecoder().decode(response.body);
        const evaluationResult = JSON.parse(bodyStr);
        runtime.log(`Agent Swarm Engine Evaluation Result: ${JSON.stringify(evaluationResult)}`);
        // 3. Calculate Final Yield / Repayment
        const targetPayout = payoutEvent.payout; // WAD scale (1e18 = full payout)
        // Proceeds from the resolved market
        const grossProceeds = (vaultShares * targetPayout) / (10n ** 18n);
        let repaymentAmount = 0n;
        let surplusAmount = 0n;
        if (grossProceeds >= vaultDebt) {
            // Standard successful resolution
            repaymentAmount = vaultDebt;
            surplusAmount = grossProceeds - vaultDebt;
            runtime.log(`Successful resolution. Repaying debt ${repaymentAmount}, Surplus: ${surplusAmount}`);
        }
        else {
            // Event resulted in less payout than expected (e.g. resolved 0 or partial)
            repaymentAmount = grossProceeds;
            surplusAmount = 0n;
            runtime.log(`Undercollateralized resolution. Proceed shortfall. Reclaimed: ${repaymentAmount}`);
        }
        const txData = spokeIface.encodeFunctionData("clearDebt", [vaultId, repaymentAmount]);
        return {
            transactions: [{
                    to: borrowerSpoke,
                    data: txData,
                    chainSelector: Number(chainId)
                }],
            vaultId,
            grossProceeds,
            repaymentAmount,
            surplusAmount,
            timestamp: Date.now()
        };
    }
    catch (error) {
        runtime.log(`Failed to fetch Vault 1 data from EVM capability: ${error}`);
        throw error;
    }
}
/**
 * Initialize Workflow Handlers
 */
const initWorkflow = (configObj) => {
    const { borrowerSpoke } = config.getAddresses({ getSecret: () => ({ result: () => ({ value: "" }) }) });
    const evm = new cre.capabilities.EVMClient(BigInt(config.sourceChainId));
    const trigger = evm.logTrigger({
        addresses: [hexToBase64(borrowerSpoke)],
        topics: [{ values: [hexToBase64("0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef")] }], // PayoutRedemption topic
    });
    return [
        cre.handler(trigger, handlerFn)
    ];
};
/**
 * Main Entry Point
 */
export async function main() {
    const runner = await Runner.newRunner();
    await runner.run(initWorkflow);
}
