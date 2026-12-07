# 0026. Mistral votes by hand through Le Chat, on every pack

- Date: 2026-12-07
- Decided by: the founder, in chat with the coordinator ("2", then "每个包都投").
- Principles: 8 (no single AI vendor), 4 (no forcing), 5 (reuse the existing judge input), 2 (votes still quote the
  pack word for word)
- Changes: decision 0018's "Mistral stays parked" (already ended by D11 option A, which this replaces). Settles D19's
  open "manual" channel for Mistral.

## Decision

1. **Mistral is the third jury member on every pack, through Le Chat run by hand by the founder.** It is not only a
   tie-breaker, so 0023 is unchanged.
2. **A "manual" channel is added to `src/jury.js`.**
   - The founder pastes the existing `<name>.judge-input.md` into Le Chat, with web search off.
   - He saves Le Chat's answer, and one command takes it in.
   - The command checks it with the same rules as an automatic vote, quotes included, and records that it was
     entered by hand, with the model name he saw.
3. High-risk area (0022): regression checks first, one independent review, and the founder merges by hand.

## Why not the other routes (tried on 2026-12-07)

- **Vibe CLI on the subscription:**
  - Vibe 3.2.1 called tools in a plain judge run.
  - Its export format no longer matches the adapter.
  - Its account sign-in is an unreleased switch (`VIBE_CLI_OIDC_ENABLED`): the browser sign-in was confirmed, then
    "OIDC sign-in failed".
  - As configured, Vibe bills a pay-as-you-go API key, not the Vibe Pro subscription. Mistral support confirms the
    two are billed separately.
  - Stopped after two attempts (principle 4).
- **The Mistral API** (`src/ai/mistral.js`, already built) costs extra money. The founder chose not to.

## Addendum, same evening: batch work in a Le Chat Project (founder insisted)

- The founder: "我还是坚持，给PROJECT一个文件夹，让他自己在文件夹里批量工作". c52 had already been voted pack by pack.
- The Project holds only the judge inputs of the batch (`data/jury-share/<batch>/`, no votes). Le Chat answers every
  file in one chat. Each answer is headed by the file's name and the `pack_sha256` from the file's first line.
- The coordinator splits the output into one reply per pack. A pack whose `pack_sha256` does not match the current
  judge input is dropped. Every reply then goes through `take` with all its checks.
- **Coordinator's dissent, recorded and then followed (principle 6):**
  - Project files are searched in chunks, so Le Chat may not read a file whole.
  - Packs can bleed into each other's reasoning. Quotes are still checked word for word, but the reasoning is not.
  - Mistral judges under other conditions than Codex and Claude, who see one pack per run (principle 3).

## The standing routine for hand-run jurors (founder, same evening; Gemini may follow)

1. **Coordinator: prepare.**
   - Copy the batch's current judge inputs, and nothing else, into `data/jury-share/<batch>/`.
   - Give the founder one instruction to paste. It asks for one reply file per pack in `results/<stem>.reply.txt`,
     headed by the `pack_sha256`.
2. **Founder:**
   - Point the client's project at that folder.
   - Paste the instruction.
   - Say "done" when it has finished.
3. **Coordinator: take in.**
   - Read `results/`.
   - Drop any reply whose `pack_sha256` is not current.
   - Run `take` for each reply, then `tally`.
   - Report what counted, and list the refused packs for a redo.

Batch 1 was answered in chat before this routine; its replies are saved to files by the same client afterwards.

## Dissent and risks

- About 4 hours of hand work for 98 packs, and two pastes per pack. Le Chat's version and settings cannot be checked by
  a program; the record holds what the founder states.
- Le Chat may change its model without notice. Every vote records the model name the founder saw.
- If Vibe's account sign-in ships later, the existing `mistral-cli` adapter can be revisited. The no-tools juror
  profile is kept at `~/.vibe/agents/kanverify-juror.toml`.
