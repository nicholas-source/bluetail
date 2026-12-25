// For tests only: NEAR's side of writing down the rules for a new wallet, so what our code checks before
// a home key signs can be tried without a real wallet. The shape is from a real answer, 2026-12-25.
import { createHash } from "node:crypto";
import { agentCreateCommitment, walletRequestChallenge, type GenerateIntentRequest, type GenerateIntentResponse, type WalletRequestMessage } from "@near-intents-agent-api/sdk";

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

const TENANT = hash({ tenant: "test" });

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
  const args = Buffer.from(JSON.stringify({ agent_policy_hash })).toString("base64");
  const wallet_request = {
    chain_id: "mainnet",
    signer_id: `0s${hash({ owner: asked.owner }).slice(0, 40)}`,
    nonce: parseInt(agentId.slice(0, 8), 16),
    created_at: `${new Date(now - 30_000).toISOString().slice(0, 19)}Z`,
    timeout_secs: 600,
    request: {
      external: [{ receiver_id: "outlayer.near", actions: [{ action: "function_call", payload: { function_name: "store_wallet_policy", args, deposit: "0", gas: "100000000000000" } }] }],
    },
  };
  return {
    type: "agent_create",
    correlation_id: `intent_${hash({ agentId }).slice(0, 43)}`,
    agent_id: agentId,
    status: "PENDING_SIGNATURE",
    expires_at: new Date(now + 570_000).toISOString(),
    signer: asked.owner,
    intent: {
      standard: "webauthn",
      payload: {
        challenge: walletRequestChallenge(wallet_request as unknown as WalletRequestMessage),
        rpId: asked.owner.rp_id,
        allowCredentials: [{ id: asked.owner.credential_id, type: "public-key" }],
        userVerification: "required",
        timeout: 120_000,
      },
    },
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
