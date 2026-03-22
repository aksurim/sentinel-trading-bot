Polymarket Documentation
Build on the world’s largest prediction market. APIs, SDKs, and tools for prediction market developers.
Developer Quickstart
Make your first API request in minutes. Learn the basics of the Polymarket platform, fetch market data, place orders, and redeem winning positions.

Get Started →

TypeScript


import { ClobClient, Side } from "@polymarket/clob-client";

const client = new ClobClient(host, chainId, signer, creds);

const order = await client.createAndPostOrder(
  { tokenID, price: 0.50, size: 10, side: Side.BUY },
  { tickSize: "0.01", negRisk: false }
);
Get Familiar with Polymarket
Learn the fundamentals, explore our APIs, and start building on the world’s largest prediction market.