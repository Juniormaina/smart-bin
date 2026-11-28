import { createPublicClient, createWalletClient, custom, defineChain, http, isAddress, parseAbi, type Address } from 'viem';
import type { Hex } from '../../types';

export const FUJI_CHAIN_ID = 43113;
export const FUJI_RPC = import.meta.env.VITE_FUJI_RPC_URL || 'https://api.avax-test.network/ext/bc/C/rpc';
/** Fuji C-Chain explorer from the Avalanche docs. If its URL layout changes, edit only this line. */
export const EXPLORER = 'https://explorer-test.avax.network/c-chain';

export const fujiChain = defineChain({
  id: FUJI_CHAIN_ID,
  name: 'Avalanche Fuji C-Chain',
  nativeCurrency: { name: 'Avalanche', symbol: 'AVAX', decimals: 18 },
  rpcUrls: { default: { http: [FUJI_RPC] } },
  blockExplorers: { default: { name: 'Avalanche Explorer', url: EXPLORER } },
  testnet: true,
});

export const REGISTRY_ABI = parseAbi([
  'function anchorRoot(bytes32 root, string uri)',
  'function getRoot(bytes32 root) view returns (bool exists, address by, uint64 timestamp, string uri)',
  'function verifyProof(bytes32 root, bytes32 leaf, bytes32[] proof) view returns (bool)',
  'function operators(address) view returns (bool)',
]);

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (a: string) => `${EXPLORER}/address/${a}`;
export const isRegistryAddress = (v: string): v is Address => isAddress(v);

interface Eip1193 {
  request(args: { method: string; params?: unknown }): Promise<unknown>;
}
/** Core wallet injects window.avalanche; other wallets inject window.ethereum. */
export const getProvider = (): Eip1193 | undefined => {
  const w = window as unknown as { avalanche?: Eip1193; ethereum?: Eip1193 };
  return w.avalanche ?? w.ethereum;
};

/** Turns wallet and contract errors into plain sentences. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (/NotOperator/.test(msg)) return 'This wallet is not allowed to anchor roots. Use the wallet that deployed the registry, or ask the owner to add it as an operator.';
  if (/AlreadyRecorded/.test(msg)) return 'This root is already anchored on the registry.';
  if (/User rejected|rejected the request|denied/i.test(msg)) return 'You cancelled the request in your wallet.';
  if (/insufficient funds/i.test(msg)) return 'Not enough test AVAX in this wallet. Get some from the Avalanche faucet.';
  return (e instanceof Error ? e.message : msg).split('\n')[0].slice(0, 200);
}

export interface RootStatus {
  exists: boolean;
  by?: Address;
  timestamp?: number;
  uri?: string;
}

const publicClient = (rpc = FUJI_RPC) => createPublicClient({ chain: fujiChain, transport: http(rpc) });

export async function readRoot(registry: Address, root: Hex, rpc?: string): Promise<RootStatus> {
  const [exists, by, timestamp, uri] = await publicClient(rpc).readContract({
    address: registry,
    abi: REGISTRY_ABI,
    functionName: 'getRoot',
    args: [root],
  });
  return exists ? { exists, by, timestamp: Number(timestamp), uri } : { exists: false };
}

export async function verifyOnChain(registry: Address, root: Hex, leaf: Hex, proof: Hex[], rpc?: string): Promise<boolean> {
  return publicClient(rpc).readContract({ address: registry, abi: REGISTRY_ABI, functionName: 'verifyProof', args: [root, leaf, proof] });
}

/** Sends anchorRoot from the user's wallet. The wallet signs; this app never sees a key. */
export async function anchorRoot(registry: Address, root: Hex, uri: string): Promise<{ hash: Hex; blockNumber: bigint }> {
  const provider = getProvider();
  if (!provider) throw new Error('No wallet found. Install the Core wallet (or MetaMask), then refresh this page.');
  const [account] = (await provider.request({ method: 'eth_requestAccounts' })) as Address[];
  const chainId = parseInt((await provider.request({ method: 'eth_chainId' })) as string, 16);
  if (chainId !== FUJI_CHAIN_ID) {
    const hexId = `0x${FUJI_CHAIN_ID.toString(16)}`;
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexId }] });
    } catch (e) {
      if ((e as { code?: number }).code !== 4902) throw e;
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: hexId, chainName: fujiChain.name, nativeCurrency: fujiChain.nativeCurrency, rpcUrls: [FUJI_RPC], blockExplorerUrls: [EXPLORER] }],
      });
    }
  }
  const wallet = createWalletClient({ account, chain: fujiChain, transport: custom(provider) });
  const hash = await wallet.writeContract({ address: registry, abi: REGISTRY_ABI, functionName: 'anchorRoot', args: [root, uri] });
  const receipt = await publicClient().waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction was mined but reverted.');
  return { hash, blockNumber: receipt.blockNumber };
}
