/**
 * Secrets Configuration for CRE Workflows
 * 
 * In production, secrets are stored in the Chainlink Vault DON using
 * Distributed Key Generation (DKG). Each DON node holds a threshold
 * share of the decryption key — no single node can access plaintext secrets.
 * 
 * For local development / simulation, secrets fall back to environment variables.
 */

export interface SecretsConfig {
  openaiApiKey: string;
  newsApiKey: string;
  perplexityApiKey: string;
  polymarketApiKey: string;
}

/**
 * Resolve secrets from the DON Vault (production) or env vars (local).
 * 
 * In a real CRE workflow, you'd use:
 *   `const key = runtime.secrets.get("OPENAI_API_KEY");`
 * 
 * This helper abstracts over both paths.
 */
export function resolveSecrets(runtime?: any): SecretsConfig {
  // Production: read from DON Vault via runtime.secrets
  if (runtime?.secrets) {
    return {
      openaiApiKey:     runtime.secrets.get("OPENAI_API_KEY")     ?? "",
      newsApiKey:       runtime.secrets.get("NEWS_API_KEY")       ?? "",
      perplexityApiKey: runtime.secrets.get("PERPLEXITY_API_KEY") ?? "",
      polymarketApiKey: runtime.secrets.get("POLYMARKET_API_KEY") ?? "",
    };
  }

  // Local development: read from environment variables
  return {
    openaiApiKey:     process.env.OPENAI_API_KEY     ?? "",
    newsApiKey:       process.env.NEWS_API_KEY       ?? "",
    perplexityApiKey: process.env.PERPLEXITY_API_KEY ?? "",
    polymarketApiKey: process.env.POLYMARKET_API_KEY ?? "",
  };
}

/**
 * Validate that critical secrets are present before workflow execution.
 * Throws descriptive errors for missing keys.
 */
export function validateSecrets(secrets: SecretsConfig): void {
  const missing: string[] = [];

  if (!secrets.openaiApiKey)     missing.push("OPENAI_API_KEY");
  // newsApiKey and perplexityApiKey are optional (fallback strategies exist)
  // polymarketApiKey is optional (public CLOB API works without auth)

  if (missing.length > 0) {
    throw new Error(
      `Missing required secrets: ${missing.join(", ")}. ` +
      `Set them via 'cre secrets encrypt' (production) or .env file (local).`
    );
  }
}
