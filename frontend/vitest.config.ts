import path from "node:path";
import {readFileSync} from "node:fs";
import { defineConfig } from "vitest/config";

const network = process.env.NEXT_PUBLIC_TESTNET ?? 'arbitrum-sepolia';
const names:Record<string,string> = {'arbitrum-sepolia':'arbitrum-sepolia-421614','robinhood-testnet':'robinhood-testnet-46630'};
if(!Object.hasOwn(names,network)) throw Error('Tests support arbitrum-sepolia and robinhood-testnet only.');
export default defineConfig({
  define:{
    "process.env.NEXT_PUBLIC_DEPLOYMENT_MANIFEST":JSON.stringify(readFileSync(path.resolve(__dirname,`../contracts/deployments/${names[network]}.json`),"utf8")),
    "process.env.NEXT_PUBLIC_FAUCET_MANIFEST":JSON.stringify(readFileSync(path.resolve(__dirname,`../contracts/deployments/faucet-${names[network]}.json`),"utf8")),
  },
  esbuild: {
    jsx: "automatic",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    env: {NEXT_PUBLIC_TESTNET: network},
    // Keep two-network runs bounded alongside local app servers/type checking.
    maxWorkers: 4,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
  },
});
