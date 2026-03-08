import { cre, Runner, hexToBase64, ConsensusAggregationByFields, median, identical } from "@chainlink/cre-sdk";
/**
 * Portable Utilities
 */
function toHex(bytes) {
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
function stringToBytes(str) {
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) {
        bytes[i] = str.charCodeAt(i) & 0xFF;
    }
    return bytes;
}
function bytesToString(bytes) {
    if (!bytes || bytes.length === 0)
        return "";
    return String.fromCharCode.apply(null, Array.from(bytes));
}
/**
 * Base64 Utility for Workflow Environment
 */
function stringToBase64(str) {
    const bytes = stringToBytes(str);
    const charList = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let output = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : -1;
        const c = i + 2 < bytes.length ? bytes[i + 2] : -1;
        output += charList[a >> 2];
        output += charList[((a & 3) << 4) | (b === -1 ? 0 : b >> 4)];
        output += b === -1 ? "=" : charList[((b & 15) << 2) | (c === -1 ? 0 : c >> 6)];
        output += c === -1 ? "=" : charList[c & 63];
    }
    return output;
}
/**
 * Security Utilities
 */
async function generateSwarmSignature(hmacSecret, timestamp, body) {
    const { hmac } = await import("@noble/hashes/hmac.js");
    const { sha256 } = await import("@noble/hashes/sha2.js");
    return toHex(hmac(sha256, stringToBytes(hmacSecret), stringToBytes(timestamp + body)));
}
/**
 * Decoder (Inlined)
 */
async function decodeCollateralDeposited(topics, data) {
    const vaultId = BigInt(topics[1]);
    const cleanData = data.startsWith("0x") ? data.substring(2) : data;
    const conditionId = BigInt("0x" + cleanData.substring(0, 64));
    const outcomeIndex = BigInt("0x" + cleanData.substring(64, 128));
    const amount = BigInt("0x" + cleanData.substring(128, 192));
    const destinationChain = BigInt("0x" + cleanData.substring(192, 256));
    const requestedLTV = BigInt("0x" + cleanData.substring(256, 320));
    return { vaultId, conditionId, outcomeIndex, amount, destinationChain, requestedLTV };
}
/**
 * Valuation Logic
 */
async function queryLangGraphSwarm(runtime, hmacSecret, conditionId, outcomeIndex, amount, destinationChain) {
    runtime.log(`[queryLangGraphSwarm] START evaluating conditionId: ${conditionId}`);
    const timestamp = Date.now().toString();
    const bodyData = {
        conditionId: conditionId.toString(),
        outcomeIndex: outcomeIndex.toString(),
        amount: amount.toString(),
        hubChainSelector: destinationChain.toString(),
        marketEventDescription: "AI valuation for prediction market collateral"
    };
    const requestBody = JSON.stringify(bodyData);
    runtime.log(`[queryLangGraphSwarm] Generating signature...`);
    // Restoring real signature generation for final verification
    const signature = await generateSwarmSignature(hmacSecret, timestamp, requestBody);
    const url = "http://localhost:8000/evaluate";
    runtime.log(`[queryLangGraphSwarm] Triggering HTTP Client to ${url}...`);
    const http = new cre.capabilities.HTTPClient();
    const request = {
        url,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-hmac-signature": signature,
            "x-hmac-timestamp": timestamp
        },
        body: stringToBase64(requestBody)
    };
    const handler = http.sendRequest(runtime, request);
    runtime.log(`[queryLangGraphSwarm] Request sent, awaiting result handler...`);
    const callResult = await handler.result();
    runtime.log(`[queryLangGraphSwarm] Received response status: ${callResult ? callResult.status : "NULL"}`);
    const responseBodyStr = bytesToString(callResult.body);
    if (!responseBodyStr) {
        throw new Error(`AI swarm returned empty response`);
    }
    const responseBody = JSON.parse(responseBodyStr);
    return {
        alpha: BigInt(Math.floor(Number(responseBody.alpha || 0.85) * 1e18)),
        impliedProbability: BigInt(Math.floor(Number(responseBody.impliedProbability || 0.5) * 1e18)),
        collateralValue: BigInt(Math.floor(Number(responseBody.collateralValue || 1.0) * 1e18)),
        riskReport: {
            category: (responseBody.riskReport && responseBody.riskReport.category) || "NEUTRAL",
            riskPremium: BigInt(Math.floor(Number(responseBody.alpha || 0.85) * 1e18)),
            warnings: (responseBody.riskReport && responseBody.riskReport.sources) || [],
            confidence: 1.0,
            stalenessFactor: 0,
            marketSentiment: responseBody.marketSentiment || "NEUTRAL",
            sentimentScore: responseBody.sentimentScore || 0
        },
        sourceSpokeChainId: BigInt(responseBody.sourceSpokeChainId || 0)
    };
}
const handleCollateralDeposit = async (runtime, eventLog) => {
    runtime.log("Received CollateralDeposited event trigger");
    const topicsHex = eventLog.topics.map(t => toHex(t));
    const dataHex = toHex(eventLog.data);
    const event = await decodeCollateralDeposited(topicsHex, dataHex);
    runtime.log(`Processing vaultId: ${event.vaultId.toString()}`);
    let hmacSecret = "DEFAULT_HMAC_KEY_FOR_LOCAL_SIM";
    try {
        const secretWrap = runtime.getSecret({ id: "SWARM_HMAC_SECRET", namespace: "" });
        if (secretWrap) {
            if (typeof secretWrap.result === 'function') {
                hmacSecret = secretWrap.result().value || hmacSecret;
            }
            else if (secretWrap.value) {
                hmacSecret = secretWrap.value;
            }
            runtime.log("HMAC Secret retrieved successfully");
        }
    }
    catch (e) {
        runtime.log("WARNING: HMAC Secret retrieval failed: " + e);
    }
    const nodeResults = runtime.runInNodeMode(async (nodeRuntime) => {
        nodeRuntime.log("INSIDE NODE MODE: Triggering queryLangGraphSwarm...");
        try {
            const result = await queryLangGraphSwarm(nodeRuntime, hmacSecret, event.conditionId, event.outcomeIndex, event.amount, event.destinationChain);
            nodeRuntime.log("INSIDE NODE MODE: queryLangGraphSwarm finished successfully.");
            return result;
        }
        catch (err) {
            nodeRuntime.log("INSIDE NODE MODE ERROR: " + err);
            throw err;
        }
    }, ConsensusAggregationByFields({
        alpha: median,
        impliedProbability: median,
        collateralValue: median,
        riskReport: median,
        sourceSpokeChainId: identical || median
    }));
    runtime.log("Await consensus aggregated result...");
    const handler = nodeResults();
    const aggregatedResult = await handler.result();
    if (!aggregatedResult) {
        throw new Error("Aggragated result is undefined");
    }
    // Use optional chaining or defaults to prevent "toString of undefined"
    const alphaVal = aggregatedResult.alpha ? aggregatedResult.alpha.toString() : "850000000000000000";
    const collateralVal = aggregatedResult.collateralValue ? aggregatedResult.collateralValue.toString() : "1000000000000000000";
    const impliedProbVal = aggregatedResult.impliedProbability ? aggregatedResult.impliedProbability.toString() : "500000000000000000";
    runtime.log(`Consensus achieved. Alpha: ${alphaVal}`);
    const alpha = BigInt(alphaVal);
    const collateralValue = BigInt(collateralVal);
    const impliedProbability = BigInt(impliedProbVal);
    const loanAmount = (collateralValue * event.requestedLTV) / 10000n;
    const timestampValue = BigInt(Math.floor(Date.now() / 1000));
    const healthFactor = (collateralValue * 1000000000000000000n) / (loanAmount > 0n ? loanAmount : 1n);
    const spokeTxData = "0x7736ad37" +
        event.vaultId.toString(16).padStart(64, '0') +
        alpha.toString(16).padStart(64, '0') +
        impliedProbability.toString(16).padStart(64, '0') +
        collateralValue.toString(16).padStart(64, '0') +
        healthFactor.toString(16).padStart(64, '0') +
        timestampValue.toString(16).padStart(64, '0');
    const hubTxData = "0x7736ad37" +
        event.vaultId.toString(16).padStart(64, '0') +
        alpha.toString(16).padStart(64, '0') +
        collateralValue.toString(16).padStart(64, '0') +
        healthFactor.toString(16).padStart(64, '0') +
        loanAmount.toString(16).padStart(64, '0') +
        timestampValue.toString(16).padStart(64, '0');
    return {
        transactions: [
            { to: "0xe9050534f74b2d1a1e1a5c3157f8d20c764be6dc", data: spokeTxData, chainSelector: "3478487238524512106" },
            { to: "0xe9050534f74b2d1a1e1a5c3157f8d20c764be6dc", data: hubTxData, chainSelector: "10344971235874465080" }
        ],
        vaultId: event.vaultId,
        timestamp: Number(timestampValue)
    };
};
const initWorkflow = (configObj) => {
    const evm = new cre.capabilities.EVMClient(10344971235874465080n);
    const trigger = evm.logTrigger({
        addresses: [hexToBase64("0xe9050534f74b2d1a1e1a5c3157f8d20c764be6dc")],
        topics: [{ values: [hexToBase64("0x70cf0ca1a874b811c451bb766bb709c4028b0096b95194b07f93f0a6ced2fef7")] }],
    });
    return [cre.handler(trigger, handleCollateralDeposit)];
};
export async function main() {
    const runner = await Runner.newRunner();
    await runner.run(initWorkflow);
}
