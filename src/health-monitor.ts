import { cre, Runtime, CronPayload, Runner } from "@chainlink/cre-sdk";
import { config } from "./utils/config";

export interface VaultState {
  vaultId: bigint;
  conditionId: bigint;
  outcomeIndex: bigint;
  amount: bigint;
  loanAmount: bigint;
  resolutionTimestamp: bigint; // Unix timestamp when the underlying market resolves
}

/**
 * Resolution Cutoff — configurable via Governance contract.
 * Default: 24 hours (86400 seconds).
 * Vaults within this window are force-liquidated regardless of health factor.
 */
const RESOLUTION_CUTOFF_SECONDS = 86400n; // 24 hours

/**
 * Health Monitor Workflow Entry Point
 * Triggered periodically via Cron/Time schedule to re-evaluate active vaults
 */
async function handlerFn(runtime: any, trigger: CronPayload) {
  runtime.log("Starting periodic health check loop");

  // 1. Fetch active vaults from BorrowerSpoke.sol
  // Assuming a specific contract address and ABI format for this demo
  const ACTIVE_STATUS = 1n; 
  
  // Example of using EVM capability (stubbed for illustration)
  runtime.log("Fetching active vault IDs from contract");
  
  // Note: in a full implementation, you'd batch this or use a graph indexer
  const vaultsToEvaluate: VaultState[] = []; // Fetched state would populate here
  
  if (vaultsToEvaluate.length === 0) {
    runtime.log("No active vaults found for evaluation");
    return { evaluatedVaults: 0 };
  }

  // ─────────────────────────────────────────────
  // 1.5 Resolution Cutoff Check (Phase 13)
  // Force-liquidate any vault whose market is within the cutoff window
  // This runs BEFORE health factor checks — it's a hard wall
  // ─────────────────────────────────────────────
  const nowSeconds = BigInt(Math.floor(Date.now() / 1000));
  const cutoffVaults = vaultsToEvaluate.filter(
    (v) => v.resolutionTimestamp > 0n && 
           nowSeconds >= v.resolutionTimestamp - RESOLUTION_CUTOFF_SECONDS
  );

  if (cutoffVaults.length > 0) {
    runtime.log(
      `⚠️ Resolution Cutoff: ${cutoffVaults.length} vault(s) within ${Number(RESOLUTION_CUTOFF_SECONDS) / 3600}h of market resolution`
    );

    const { actions } = await import("./liquidator");

    for (const vault of cutoffVaults) {
      runtime.log(
        `[CUTOFF] Force-liquidating Vault ${vault.vaultId} — market resolves at ${vault.resolutionTimestamp}`
      );
      await actions.handleLiquidation(runtime, { vaultId: vault.vaultId });
    }
  }

  // 2. Run Node Mode re-evaluations (health factor checks)
  // @ts-ignore - stubbing for demonstration purposes
  const updateReports = runtime.runInNodeMode((nodeRuntime) => {
    const nodeStubs = vaultsToEvaluate.map(vault => {
      // Each node would query the AI swarm here again
      return {
        vaultId: vault.vaultId,
        newCollateralValue: vault.amount * 5n, // Placeholder
        newHealthFactor: 15n * 10n**17n, // Placeholder 1.5
      };
    });
    
    return nodeStubs;
  })(runtime); // mock execution 

  // @ts-ignore
  const resultData = updateReports.result() as any[];

  // 3. Process Liquidations (health factor based)
  // Filter vaults whose health factor dipped below the maintenance margin
  const maintenanceMargin = 12n * 10n**17n; // 1.2
  const liquidatableVaults = resultData.filter((r: any) => r.newHealthFactor < maintenanceMargin);

  let transactions: any[] = [];

  if (liquidatableVaults.length > 0) {
    runtime.log(`Found ${liquidatableVaults.length} vaults subject to liquidation (health factor breach)`);
    
    // Instead of pushing to the slow Dutch Auction on the Hub,
    // we instantly trigger the Protocol-Native market dump on the Spoke.
    const { actions } = await import("./liquidator");

    for (const vault of liquidatableVaults) {
      runtime.log(`Dispatching Direct Liquidation for Vault ${vault.vaultId}`);
      // In a true CRE environment, this might be a sub-workflow trigger or a direct async call.
      // For this implementation, we call the execution logic directly.
      await actions.handleLiquidation(runtime, { vaultId: vault.vaultId });
    }
  }

  return {
    transactions,
    evaluatedVaults: vaultsToEvaluate.length,
    liquidationsTriggered: liquidatableVaults.length,
    resolutionCutoffTriggered: cutoffVaults.length,
    timestamp: Date.now()
  };
}

/**
 * Initialize Workflow Handlers
 */
const initWorkflow = (configObj: any) => {
  const cronTrigger = new cre.capabilities.CronCapability().trigger({
    schedule: "0 * * * *", // Hourly
  });

  return [
    cre.handler(
      cronTrigger,
      handlerFn
    )
  ];
};

/**
 * Main Entry Point
 */
export async function main() {
  const runner = await Runner.newRunner();
  await runner.run(initWorkflow);
}
