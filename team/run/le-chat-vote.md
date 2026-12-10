# Mistral's vote by hand, through Le Chat

Decision 0026: Mistral votes on every pack. The founder makes the vote in Le Chat; the program checks it like any
other vote (answer shape, every quote word for word in the pack's excerpts, the verdict rules).

## The founder's part: one paste, nothing else (founder, 2026-12-10)

The founder makes no files, renames nothing and drags nothing. Per batch the coordinator:

1. copies only the judge inputs into `data/jury-share/<batch>/` and creates its empty `results/` folder;
2. gives the founder the instruction below in one copyable block, with the batch folder filled in;
3. when the founder says "done", reads `results/` itself: takes in each reply with `take` (matching a reply to its
   pack by the file name, or by its content when Mistral named it otherwise), runs `tally`, and redoes nothing by hand
   that the program can handle.

The instruction (the coordinator fills in the folder):

```
Open the folder C:\Users\gaoyi\Desktop\KANVERIFY\data\jury-share\<batch>. For each file there ending in .judge-input.md, treat it as a separate task with no memory of the others: follow the instructions inside that file exactly and answer only with the JSON object it asks for. Save each answer, unedited, in the subfolder results, named after the input with .judge-input.md replaced by .reply.txt (c169.judge-input.md -> results\c169.reply.txt). Quote excerpts exactly as they appear in the input. Do not search the web and do not read any other file.
```

## Once: a Le Chat Project for standing settings only

Web search off, memory off, short standing instructions. **Upload no files to the Project**: Project files are
searched in chunks, so text from other packs can leak into a vote. Each pack's text goes into its own chat.

## Per pack

1. A **new chat** in that Project.
2. Paste the whole text of `<name>.judge-input.md` from beside the pack, never from a copy (`take` checks only that
   file, so a copy may be stale). Do not run
   `node src/jury.js vote` just to get it: that makes the judge input again and can void the votes already made.
3. Note the model name Le Chat shows. Copy its whole reply, unedited, into a text file, e.g. `reply.txt`.
4. Take it in:

   ```
   node src/jury.js take <name>.pack.json reply.txt --member mistral --model "<model name Le Chat showed>"
   ```

5. Then `node src/jury.js tally <name>.pack.json`. Once OpenAI, Anthropic and Mistral have voted it closes a new
   round; on a pack already closed with two votes that is a new round with three, and at the desk an item you had
   decided comes back as "New votes since your last decision".

## When the reply is refused

Nothing is written; the command says why.

- **more than one answer / not in the judge prompt's shape (unknown field, missing field)**: ask Le Chat again in the
  same chat for a single JSON object only, then save that reply instead.
- **not found verbatim / a verdict rule / no JSON answer**: ask again in a new chat with the same paste. Never edit the
  reply by hand: the vote keeps the reply it came from, and an edited answer does not count.
- **the judge input was made again after the reply was saved**: paste the current judge input, save a new reply.
- **judge input missing / made for another pack, prompt or system text**: every vote of the pack is void, not only
  Mistral's. Tell the coordinator.
- **... already exists**: Mistral has a vote on this pack. `--replace` moves it aside (never deletes it).
