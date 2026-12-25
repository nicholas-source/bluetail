// For tests only: NEAR's side of writing down rules and permissions, so what our code checks before a
// home key signs can be tried without a real wallet. The shapes are from real answers, 2026-12-25.
import { createHash } from "node:crypto";
import { agentCreateCommitment, offchainMessageChallenge, walletRequestChallenge, type GenerateIntentRequest, type GenerateIntentResponse, type OffchainMessage, type WalletRequestMessage } from "@near-intents-agent-api/sdk";

type Create = Extract<GenerateIntentRequest, { type: "agent_create" }>;

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, sorted(inner)]))
      : value;
const hash = (value: object) => createHash("sha256").update(JSON.stringify(sorted(value))).digest("hex");

/** NEAR answers with the same rules in its own order (seen 2026-12-25). */
const reordered = ({ limits: { daily, per_transaction }, ...rest }: Create["policy"]) => ({ limits: { per_transaction, daily }, ...rest });

export const TENANT = hash({ tenant: "test" });

type Owner = Extract<Create["owner"], { type: "passkey" }>;

const asking = (owner: Owner, challenge: string) => ({
  standard: "webauthn",
  payload: { challenge, rpId: owner.rp_id, allowCredentials: [{ id: owner.credential_id, type: "public-key" }], userVerification: "required", timeout: 120_000 },
});

const signerId = (owner: Owner) => `0s${hash({ owner }).slice(0, 40)}`;

const storing = (agent_policy_hash: string, owner: Owner, nonce: number, now: number) =>
  ({
    chain_id: "mainnet",
    signer_id: signerId(owner),
    nonce,
    created_at: `${new Date(now - 30_000).toISOString().slice(0, 19)}Z`,
    timeout_secs: 600,
    request: {
      external: [
        {
          receiver_id: "outlayer.near",
          actions: [{ action: "function_call", payload: { function_name: "store_wallet_policy", args: Buffer.from(JSON.stringify({ agent_policy_hash })).toString("base64"), deposit: "0", gas: "100000000000000" } }],
        },
      ],
    },
  }) as unknown as WalletRequestMessage;

type Update = Extract<GenerateIntentRequest, { type: "policy_update" }>;
type Issue = Extract<GenerateIntentRequest, { type: "grant_issue" }>;

/** New rules for a wallet that exists. */
export function writtenChange(asked: Update, owner: Owner, now = Date.now()): GenerateIntentResponse {
  const revision = asked.expected_revision + 1;
  const { agent_id, policy } = asked;
  const once = hash({ agent_id, policy, now });
  const agent_policy_hash = hash({ domain: "near-intents-agent-api.policy.v1", tenantId: TENANT, agentId: agent_id, revision, policy });
  const wallet_request = storing(agent_policy_hash, owner, parseInt(once.slice(0, 8), 16), now);
  const [to] = policy.destinations.list as { chain?: string; address?: string }[];
  return {
    type: "policy_update",
    correlation_id: `intent_${once.slice(0, 43)}`,
    agent_id,
    status: "PENDING_SIGNATURE",
    expires_at: new Date(now + 570_000).toISOString(),
    signer: owner,
    intent: asking(owner, walletRequestChallenge(wallet_request)),
    preview: {
      policy: reordered(policy),
      summary: `Install account policy revision ${revision}. It applies to every connection on this account once the provider confirms it: every grant, yours and each agent's, can do exactly what these rules allow. Actions: withdraw; confidential on. Destinations: ${to ? `only withdraw: ${to.chain} ${to.address} (no memo)` : "any"}.`,
      revision,
      policy_hash: hash(policy),
      previous_revision: asked.expected_revision,
      wallet_request,
    },
  } as unknown as GenerateIntentResponse;
}

/** A permission for another key. */
export function writtenPermission(asked: Issue, owner: Owner, now = Date.now()): GenerateIntentResponse {
  const { agent_id, label, credential, expires_at } = asked;
  const nonce = hash({ agent_id, label, credential, now });
  const payload = JSON.stringify({ agent_id, credential, domain: "near-intents-agent-api.agent-grant.v6", expires_at_ms: Date.parse(expires_at), issued_at_ms: now, label, network: "mainnet", nonce, owner, tenant_id: TENANT });
  const offchain_message = { chain_id: "mainnet", signer_id: signerId(owner), timestamp: new Date(now).toISOString(), payload } as unknown as OffchainMessage;
  return {
    type: "grant_issue",
    correlation_id: `intent_${nonce.slice(0, 43)}`,
    agent_id,
    status: "PENDING_SIGNATURE",
    expires_at: new Date(now + 280_000).toISOString(),
    signer: owner,
    intent: asking(owner, offchainMessageChallenge(offchain_message)),
    preview: { summary: `Let "${label}" (the holder of the private key) act on this account under its policy until ${expires_at}.`, offchain_message },
  } as unknown as GenerateIntentResponse;
}

export function writtenRules(asked: Create, agentId: string, now = Date.now()): GenerateIntentResponse {
  if (asked.owner.type !== "passkey" || !asked.grant) throw new Error("Only a passkey with a first phone.");
  const nonce = hash({ domain: "near-intents-agent-api.agent-create-grant.v1", tenantId: TENANT, agentId });
  const owner_message = {
    domain: "near-intents-agent-api.agent-grant.v6",
    network: "mainnet",
    recipient: "api.agentsonintents.com",
    owner: asked.owner,
    tenant_id: TENANT,
    agent_id: agentId,
    wallet_id: "00000000-0000-4000-8000-000000000000",
    label: asked.grant.label,
    credential: asked.grant.credential,
    owner_epoch: 1,
    nonce,
    issued_at_ms: now,
    expires_at_ms: Date.parse(asked.grant.expires_at),
  };
  const grant = { grant_id: hash({ tenant: TENANT, agent: agentId, nonce }), owner_message };
  const agent_policy_hash = agentCreateCommitment({ tenantId: TENANT, agentId, policy: asked.policy, grant: owner_message as never });
  const wallet_request = storing(agent_policy_hash, asked.owner, parseInt(agentId.slice(0, 8), 16), now);
  return {
    type: "agent_create",
    correlation_id: `intent_${hash({ agentId }).slice(0, 43)}`,
    agent_id: agentId,
    status: "PENDING_SIGNATURE",
    expires_at: new Date(now + 570_000).toISOString(),
    signer: asked.owner,
    intent: asking(asked.owner, walletRequestChallenge(wallet_request)),
    preview: {
      summary: `Create agent "${asked.name}" owned by passkey ${asked.owner.credential_id.slice(0, 12)}… and install its first policy. Also let "${asked.grant.label}" (the holder of the private key with thumbprint EUQO515CZ4uHTdWiG54GDwBhumnXDUC1yPAJtWElWK4) act on this account under its policy until ${asked.grant.expires_at}. If by the time this applies another agent has bound its token or the grant has expired, the agent is created without it. This is an experimental, mainnet-only beta service. You may lose all assets you put in this wallet, or lose access to them. Keep amounts small.`,
      policy: reordered(asked.policy),
      revision: 1,
      previous_revision: 0,
      policy_hash: hash(asked.policy),
      grant,
      wallet_request,
    },
  } as unknown as GenerateIntentResponse;
}
