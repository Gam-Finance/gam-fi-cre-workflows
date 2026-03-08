/**
 * Interface representing the Decoded CollateralDeposited EVM event
 */
export interface CollateralDepositedEvent {
  vaultId: bigint;
  owner: string;
  conditionId: bigint;
  outcomeIndex: bigint;
  amount: bigint;
  destinationChain: bigint;
  requestedLTV: bigint;
}

/**
 * Interface representing a decoded Gnosis CTF PayoutRedemption event
 */
export interface PayoutRedemptionEvent {
  conditionId: bigint;
  index: bigint;
  payout: bigint;
}

/**
 * Event decoders for the CRE workflow triggers
 * Manual hex decoding to avoid ethers/Buffer dependencies in sandbox
 */
export const Decoder = {

  /**
   * Decode the CollateralDeposited event from BorrowerSpoke.sol
   */
  async decodeCollateralDeposited(
    topics: string[],
    data: string,
    runtime: any
  ): Promise<CollateralDepositedEvent> {
    runtime.log("Inside manual decodeCollateralDeposited");
    
    // topics[0] is event signature hash
    // topics[1] is indexed vaultId
    // topics[2] is indexed owner
    
    const vaultId = BigInt(topics[1]);
    const owner = "0x" + topics[2].substring(26); // Last 20 bytes
    
    // data contains non-indexed: conditionId, outcomeIndex, amount, hubChainSelector, requestedLTV
    // Each is 32 bytes (64 hex characters)
    const cleanData = data.startsWith("0x") ? data.substring(2) : data;
    
    const conditionId = BigInt("0x" + cleanData.substring(0, 64));
    const outcomeIndex = BigInt("0x" + cleanData.substring(64, 128));
    const amount = BigInt("0x" + cleanData.substring(128, 192));
    const destinationChain = BigInt("0x" + cleanData.substring(192, 256));
    const requestedLTV = BigInt("0x" + cleanData.substring(256, 320));
    
    return {
      vaultId,
      owner,
      conditionId,
      outcomeIndex,
      amount,
      destinationChain,
      requestedLTV
    };
  },

  /**
   * Decode the PayoutRedemption event from Gnosis CTF Exchange
   */
  async decodePayoutRedemption(topics: string[], data: string): Promise<PayoutRedemptionEvent> {
    // topics[2] is conditionId
    const conditionId = BigInt(topics[2]);

    const cleanData = data.startsWith("0x") ? data.substring(2) : data;
    // data: uint256[] indexSets, uint256 payout
    // Simplified: payout is the last uint256 (64 hex chars)
    const payout = BigInt("0x" + cleanData.substring(cleanData.length - 64));
    
    // indexSets is dynamic, but for simple markets we assume first index
    const index = 0n; 
    
    return {
      conditionId,
      index,
      payout
    };
  }
};
