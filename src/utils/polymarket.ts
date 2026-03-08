/**
 * @title polymarket.ts
 * @notice Utility for interacting with the Polymarket CTF Exchange & CLOB API
 */
import { cre } from "@chainlink/cre-sdk";

const http = new cre.capabilities.HTTPClient();

export interface OrderbookResponse {
  bids: { price: string; size: string }[];
  asks: { price: string; size: string }[];
}

/**
 * Fetches the live orderbook depth for a specific ERC-1155 CTF token condition
 * @param conditionId The Polymarket Condition/Token ID
 */
export async function fetchPolymarketOrderbook(runtime: any, conditionId: bigint | string): Promise<OrderbookResponse | null> {
  try {
    // Polymarket's Gamma API endpoints map token_id to book
    const url = `https://clob.polymarket.com/book?token_id=${conditionId.toString()}`;
    
    const response: any = await http.sendRequest(runtime, {
      url,
      method: "GET",
      headers: { "Accept": "application/json" }
    }).result();
    
    if (!response || !response.body) {
      console.error(`[Polymarket API] Failed to fetch. Status: ${response?.status}`);
      return null;
    }

    const data = JSON.parse(new TextDecoder().decode(response.body));
    
    // Sort bids highest to lowest (best price first)
    if (data.bids && Array.isArray(data.bids)) {
      data.bids.sort((a: any, b: any) => parseFloat(b.price) - parseFloat(a.price));
    }

    return {
      bids: data.bids || [],
      asks: data.asks || []
    };
  } catch (error) {
    console.error(`[Polymarket API] Exception fetching orderbook:`, error);
    return null;
  }
}
