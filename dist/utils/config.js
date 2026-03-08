/**
 * @title config.ts
 * @notice Centralized configuration for CRE Workflows
 */
export const config = {
    // Source Chain (Base Sepolia CCIP Selector for Hub-Hub simulation)
    sourceChainId: "10344971235874465080",
    // Destination Chain (Base Sepolia CCIP Selector)
    destinationChainId: "10344971235874465080",
    hubChainSelector: "10344971235874465080", // Base Sepolia CCIP Selector
    /**
     * Helper to retrieve contract addresses from Runtime Secrets or use fallbacks for local test
     */
    getAddresses: (runtime) => {
        const getSafeSecret = (id, fallback) => {
            try {
                const secret = runtime.getSecret({ id, namespace: "" }).result();
                return secret.value || fallback;
            }
            catch (e) {
                return fallback;
            }
        };
        return {
            borrowerSpoke: getSafeSecret("BORROWER_SPOKE_ADDRESS", "0x0000000000000000000000000000000000000000"),
            hubReceiver: getSafeSecret("HUB_RECEIVER_ADDRESS", "0x0000000000000000000000000000000000000000"),
            polymarketAdapter: getSafeSecret("POLYMARKET_ADAPTER_ADDRESS", "0x0000000000000000000000000000000000000000")
        };
    },
    // ABIs required for EVM calls within the DON
    borrowerSpokeAbi: [
        {
            "inputs": [{ "internalType": "uint256", "name": "vaultId", "type": "uint256" }],
            "name": "getVault",
            "outputs": [
                {
                    "components": [
                        { "internalType": "address", "name": "owner", "type": "address" },
                        { "internalType": "address", "name": "tokenContract", "type": "address" },
                        { "internalType": "uint256", "name": "conditionId", "type": "uint256" },
                        { "internalType": "uint256", "name": "outcomeIndex", "type": "uint256" },
                        { "internalType": "uint256", "name": "amount", "type": "uint256" },
                        { "internalType": "uint256", "name": "loanAmount", "type": "uint256" },
                        { "internalType": "uint256", "name": "collateralValue", "type": "uint256" },
                        { "internalType": "uint256", "name": "healthFactor", "type": "uint256" },
                        { "internalType": "uint64", "name": "hubChainSelector", "type": "uint64" },
                        { "internalType": "uint256", "name": "requestedLTV", "type": "uint256" },
                        { "internalType": "uint256", "name": "lastOracleUpdate", "type": "uint256" },
                        { "internalType": "uint256", "name": "resolutionTimestamp", "type": "uint256" },
                        { "internalType": "enum IBorrowerSpoke.VaultStatus", "name": "status", "type": "uint8" }
                    ],
                    "internalType": "struct IBorrowerSpoke.Vault",
                    "name": "",
                    "type": "tuple"
                }
            ],
            "stateMutability": "view",
            "type": "function"
        },
        {
            "inputs": [
                {
                    "components": [
                        { "internalType": "uint256", "name": "vaultId", "type": "uint256" },
                        { "internalType": "uint256", "name": "alpha", "type": "uint256" },
                        { "internalType": "uint256", "name": "impliedProbability", "type": "uint256" },
                        { "internalType": "uint256", "name": "collateralValue", "type": "uint256" },
                        { "internalType": "uint256", "name": "healthFactor", "type": "uint256" },
                        { "internalType": "uint256", "name": "timestamp", "type": "uint256" }
                    ],
                    "internalType": "struct IBorrowerSpoke.ValuationReport",
                    "name": "report",
                    "type": "tuple"
                }
            ],
            "name": "receiveValuation",
            "outputs": [],
            "stateMutability": "nonpayable",
            "type": "function"
        }
    ],
    polymarketAdapterAbi: [
        {
            "inputs": [
                { "internalType": "uint256", "name": "vaultId", "type": "uint256" },
                { "internalType": "address", "name": "tokenContract", "type": "address" },
                { "internalType": "uint256", "name": "tokenId", "type": "uint256" },
                { "internalType": "uint256", "name": "amount", "type": "uint256" },
                { "internalType": "bytes", "name": "orderPayload", "type": "bytes" },
                { "internalType": "bytes", "name": "signature", "type": "bytes" }
            ],
            "name": "executeLiquidateSwap",
            "outputs": [],
            "stateMutability": "nonpayable",
            "type": "function"
        }
    ],
    hubReceiverAbi: [
        {
            "inputs": [
                {
                    "components": [
                        { "internalType": "uint256", "name": "vaultId", "type": "uint256" },
                        { "internalType": "uint256", "name": "alpha", "type": "uint256" },
                        { "internalType": "uint256", "name": "collateralValue", "type": "uint256" },
                        { "internalType": "uint256", "name": "healthFactor", "type": "uint256" },
                        { "internalType": "uint256", "name": "loanAmount", "type": "uint256" },
                        { "internalType": "uint256", "name": "timestamp", "type": "uint256" }
                    ],
                    "internalType": "struct CCIPMessageCodec.ValuationPayload",
                    "name": "payload",
                    "type": "tuple"
                }
            ],
            "name": "receiveValuation",
            "outputs": [],
            "stateMutability": "nonpayable",
            "type": "function"
        }
    ]
};
