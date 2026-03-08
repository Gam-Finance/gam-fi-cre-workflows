import { Decoder } from "../src/utils/decoder";
import { ethers } from "ethers";

describe("Decoder Utilities", () => {
  describe("decodeCollateralDeposited", () => {
    it("should correctly parse standard CollateralDeposited EVM logs", () => {
      const vaultId = 42n;
      const owner = "0x1234567890123456789012345678901234567890";
      const conditionId = 1001n;
      const outcomeIndex = 1n;
      const amount = 500n * 10n**18n;
      const destinationChain = 16015286601757825753n;
      const requestedLTV = 40n * 10n**16n; // 40%

      // Mock topics
      // Topic 0: Keccak hash of signature
      const topic0 = Decoder.COLLATERAL_DEPOSITED_TOPIC;
      // Topic 1: vaultId (indexed uint256)
      const topic1 = ethers.AbiCoder.defaultAbiCoder().encode(["uint256"], [vaultId]);
      // Topic 2: owner (indexed address)
      const topic2 = ethers.AbiCoder.defaultAbiCoder().encode(["address"], [owner]);

      // Mock data (non-indexed)
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "uint256", "uint64", "uint256"],
        [conditionId, outcomeIndex, amount, destinationChain, requestedLTV]
      );

      const topics = [topic0, topic1, topic2];
      const decoded = Decoder.decodeCollateralDeposited(topics, data);

      expect(decoded.vaultId).toBe(vaultId);
      // ethers.getAddress transforms to checksummed address
      expect(decoded.owner).toBe(ethers.getAddress(owner));
      expect(decoded.conditionId).toBe(conditionId);
      expect(decoded.outcomeIndex).toBe(outcomeIndex);
      expect(decoded.amount).toBe(amount);
      expect(decoded.hubChainSelector).toBe(destinationChain);
      expect(decoded.requestedLTV).toBe(requestedLTV);
    });
  });
});
