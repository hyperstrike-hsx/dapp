# Index incident runbook

This repository is a pilot candidate, not a production approval. Never substitute demo prices when a provider or reporter fails.

SEV-1: preserve payloads, replay inputs, signatures, receipts and the affected block range. Pause creation and affected trading. Record the affected canonical index and an immutable incident report hash. Remove compromised signer authority through the separately controlled oracle administration path. Existing final redemptions and accrued fee claims remain callable. Reproduce the disputed observation against independently committed inputs; publish a correction record, never update an observation.

SEV-2: publish degraded/unavailable status for an outage or too few agreeing reporters. Alert immediately for unavailable indexes and source age >5 minutes. Refuse new slots below 90% confidence. Settlement requires 85%, full boundary coverage and at least three samples. Try ±5 minutes, then ±15 minutes with at most 15 minutes between valid observations. After 24 hours without a defensible value, propose INVALID and honor the challenge window.

Chain indexer: run against finalized blocks with independent RPC confirmation. A checkpoint hash mismatch halts indexing. Preserve the old database; rebuild a new audit read model from the deployment block after investigation. Do not delete or edit historical rows to hide the reorg.

Reporter hosts: run the same implementation on at least three isolated hosts/accounts, each with its own raw source ingestion and its own IP. Index values are not signed by any host: the Chainlink CRE workflow takes their median and the DON signs the report. A reporter that disagrees with the others by more than 50 bps is left out of the median; investigate it rather than restarting it blindly. If fewer than three agree, nothing is published for that slot and settlement falls back to its wider windows. A compromised workflow owner or forwarder is removed through `setWorkflow` on both receivers, `IndexOracle` and `HsxCreReference` (oracle administration, timelocked). The HSX reference price comes from the same workflow, read by the DON nodes themselves; while it is missing or more than 10% from the pool TWAP, STRIKE minting stops and nothing else is affected.

Before resuming: replay bit-for-bit, verify active methodology, reconcile collateral/claims and fee balances, review the public incident report, and obtain the configured multisig/timelock authorization. No operator can type a replacement settlement price into the contracts.
