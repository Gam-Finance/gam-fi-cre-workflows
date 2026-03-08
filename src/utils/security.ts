import { Runtime } from "@chainlink/cre-sdk";
import { bytesToHex, stringToBytes } from "./hex";


/**
 * Utility to generate HMAC signatures for secure communication with the AI Swarm
 */
export async function generateSwarmSignature(
  runtime: any,
  timestamp: string,
  body: string
): Promise<string> {
  const hmacSecret = runtime.getSecret({ id: "SWARM_HMAC_SECRET", namespace: "" }).result().value;
  const { hmac } = await import("@noble/hashes/hmac.js");
  const { sha256 } = await import("@noble/hashes/sha2.js");
  
  return bytesToHex(
    hmac(
      sha256,
      stringToBytes(hmacSecret),
      stringToBytes(timestamp + body)
    )
  );
}
