# HyperStrike range finishes

Scoring 8/8 unlocks the selected family for free on this device. Anyone can call `mint(uint256 family)` directly with exactly 1 native HYPE on HyperEVM, plus gas. Both paths cover all six weapons. No challenge proof, award key, receipt service or token allowance is needed.

IDs 1 through 24 correspond to the permanent range codes. Each wallet may mint each ID once. The ERC-1155 collection forwards payment to the immutable treasury in the same transaction. A refused payment reverts the mint. There is no admin mint, upgrade, transfer or burn path. The token contains on-chain JSON and SVG identification. The weapon art is rendered by the game.

Follow the [Remix release instructions](skin-launch.md) for the static prediction launch. Keep the original collection address in future clients so players can recover their purchases through wallet balance reads. Losing wallet access can permanently lose access to a paid unlock.

Matsuri (Kitsune) and Eclipse (Event Horizon) append IDs 23 and 24. A deployed 22-family collection cannot issue them. Its existing IDs and fee tiers remain valid. Both additions can be earned in the game independently of minting.

## Native market discounts

Deploy and verify the collection before the native market factory. Use the build with `familyCount(address)`. Confirm that a new wallet starts at zero and the count equals the number of distinct IDs held after minting. Each trade reads this count, so a reliable, immutable implementation is required. Any paying wallet can mint without playing. Treat the discount as a purchase benefit.

Set `RANGE_FINISH_ADDRESS` for native preflight and deployment. In the existing `HS_REVIEW_REPORT` JSON include a `finishes` object with the reviewed `address` and `codeHash` (keccak256 of deployed runtime bytecode). The deployment emits the same address for the API and `VITE_RANGE_FINISH_ADDRESS` for the web build. When configured, these addresses must agree. Omitting both the collection and its review entry creates a flat 20 bps deployment. Changing environment variables after deployment cannot enable discounts on an existing factory.

Rehearse with an empty wallet and with one or more minted families. Check the [rate schedule](../../docs/INDEX_NATIVE_SPEC.md#skin-ownership-and-trading-fees), both trade directions, the fee on the market's `Traded` event, and vault accruals. Switch accounts after quoting to confirm that the ticket requires a new quote.
