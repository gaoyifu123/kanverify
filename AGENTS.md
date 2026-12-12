# Instructions for any coding agent

This project keeps one set of instructions so that no AI vendor is required (principle 8).

1. Read `PRINCIPLES.md` first. The eight principles there override everything else.
2. Then read `CLAUDE.md`. It is written for Claude Code but applies to any agent:
   working rules, where things are, what not to do.
3. Team roles and hand-off formats are in `team/README.md`.

Talk to the founder in Chinese. Write code, identifiers and commit messages in English.

## AI 编码规范（验证优先）

> Founder, 2026-11-26 (decision 0019): binding for every agent, second only to `PRINCIPLES.md`. Source: `docs/ai/rollout-brief.md`.
> Until there is a pull-request flow, "PR" below means one commit on main. `docs/ai/rule-map.md` is not yet written:
> it is rollout step 1, starting the week of 2026-11-30. Until it exists, the trust level is 0.

### 完成的定义
- 报告"完成"时必须附证据：实际运行的命令、关键输出、必要时附截图或录屏。
  "应该可以""编译通过""mock 测试通过"都不算完成。
- 验证对象是真实产物（真实运行的应用、真实命令行输入输出），不是替身。
- 报告数字（性能、计数、结果）时，说明是什么限制了这个数字。

### 修 bug 和改行为
1. 先写验收标准：要的到底是什么行为。
2. 写一个回归检查，修之前失败、修之后通过，两次结果都贴进 PR。
3. 把修复放在所有入口都经过的共享接口上；把旧路径的调用方迁走，再删旧 API。
4. 修根因，不要只消掉报错。

### 纠正怎样固化
- 同一类错误被指出第二次时，不在本文件加一行，而是按顺序选第一个可行的：
  改设计让错的写法不存在 → lint / 类型 / CI 检查 → 运行时检查 → 最后才写成文字规则。
- 新的检查登记到 `docs/ai/rule-map.md`。
- 本文件只放需要判断、写不成代码的规则，并写明"为什么"。

### 改动的形状
- 一个 PR 只做一件事；每个提交都停在可验证的状态。
- 不绕过检查：不关类型检查、不加忽略注释、不跳过或删除测试、不放宽断言。
  确实需要例外，写明理由并请维护者同意。
- 只写解释"为什么"的注释；不写讲历史或"临时修一下"的注释。

### 规模
- 当前信任等级见 `docs/ai/rule-map.md` 末尾。没达到相应等级之前，不开更多并行代理，不自动合并。

## Review guidelines

For any reviewer, human or AI (Codex on GitHub included). Review against `PRINCIPLES.md` first; code style comes last.

**Treat as P0 (blocks a merge):**
- **Principle 2, no source, no record.** Any path that stores a claim without its original source, or publishes a
  verdict without evidence. Any way around the constraints in `db/schema.sql`. Any ledger write that does not go
  through `confirm()` in `src/ledger.js` with its checks.
- **No unconfirmed conclusion is published.** The founder confirms every publication. Look for anything that can
  publish what he did not confirm or click:
  - the desk's unanimous list (decision 0027);
  - majority batches and the phone review page `apply` (0037);
  - the site export, which must read only confirmed ledger snapshots.
- **Principle 1.** An "unverifiable" verdict without what is missing and where it is stuck must be refused.
- **Principle 3, one ruler.** Rules that treat one speaker, country or party differently; code or prompts that
  guess motives. Jury rules: a model never judges its own company's boss (0032).
- **Principle 8.** Business code calling an AI vendor's API directly instead of through the AI layer. Data or
  evidence leaving this machine. A new runtime dependency (the stack is zero-dependency Node.js, SQLite, static
  HTML; decision 0001).
- **Security.** Injection into HTML or SQL, unescaped values from sources or models, desk endpoints without the
  token and Origin checks.

**Treat as P1:**
- **Principle 4.** Code that forces around a problem instead of fixing its cause.
- **Principle 5.** Complexity a simpler existing part could handle.
- **Tests.** Missing regression tests for a behaviour change (see "AI 编码规范" above).
- **Decisions.** Drift from the decision records in `docs/decisions/`. Each record names the principle it rests on.

**Also judge the strategy, not only the code:** where a decision record or `docs/roadmap/` conflicts with a principle,
say so. Have backbone (principle 6): disagree plainly, with the reason, and never flatter.
