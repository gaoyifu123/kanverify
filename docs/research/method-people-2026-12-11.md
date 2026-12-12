# How to find the most important and most talked-about people: a rerunnable method (research, 2026-12-11)

Research agent, for the coordinator and the founder. This is step 1 of the founder's plan for people: a **method**.
It is not the final pick. Step 2, choosing the people, is the founder's. Nothing here is decided.

## Summary (one screen)

- **The founder's idea was magazine covers. Tested today, covers cannot be the main score.**
  1. Most French magazines **refuse automated reading**: L'Express, Le Point, L'Obs, Marianne, Paris Match and
     Challenges all refused. The Economist did too.
  2. The person on a cover is usually **in the picture, not in the text**, so a simple agent cannot count it.
  3. Covers are **too few to rank anyone**. TIME in 2025: Trump 3 covers, every other person 1.
- **What works, free and without an account:** Wikipedia page views in **French and in English**, month by month
  since July 2015, plus Wikidata to tell a politician from a business leader.
- **Proposed method (5 steps, once a month):**
  1. **Pool by seat, not by fame.** Politics: leaders, ministers, party leaders, candidates (FR, UK, US, CA, plus a
     short international list). Economy: heads of the largest listed companies and of the IMF, World Bank, WTO,
     OECD. Other: heads of a short list of bodies (WHO, IOC, FIFA, NASA, the Pope …). The founder sets the seat lists
     once.
  2. **Watch list.** People who are hot on Wikipedia but hold no seat (e.g. a new mayor) are shown separately.
  3. **Eligibility.** Living, seat held in the last 12 months, a Wikipedia article in FR or EN.
  4. **Score.** Median monthly views in FR and in EN, each turned into a rank, then averaged, so English cannot
     drown French.
  5. **Editorial check.** Count the **number of different outlets** (not issues) that put the person on a cover
     or an annual list in the year. Shown next to the score, settles ties, never replaces it.
- **Output:** one ranked list per bucket with links. The founder picks in step 2, about 5 politics, 3 economy,
  2 other for every 10 people.
- **Demo run (draft, section 3).** A first try that found people by fame alone failed: Rihanna came top of
  "economy" and Timothée Chalamet top of "other". The seat-based run works:
  - **Politics:** Trump, Musk, Putin, Macron, Charles III, Mamdani, Netanyahu, Bardella, Meloni, Vance …
  - **Economy:** Arnault, Huang, Ternus, Dimon, Nadella …
  - **Other:** Pope Leo XIV, Infantino, Isaacman …
  - The fame-based politics pool **missed Mark Carney**, Canada's prime minister.
- **Two things the founder should know:**
  - TIME's Person of the Year 2026 (announced 10 Dec) is **Dario Amodei, the head of Anthropic**, the company that
    makes the AI behind KANVERIFY. Under principles 3 and 8, any Anthropic person needs a written conflict note and
    a check by someone other than a Claude agent.
  - "Most talked about" is not the same as "makes checkable claims". The list only says **who to look at**. Gates
    G1 to G9 (see the 2026-12-10 selection note) still decide which claims get in.

---

## 1. Candidate signals: what an agent can actually fetch

Tested on 11 Dec 2026 with the project's web fetch tool and plain `curl`. "Refused" means our fetch tool was
refused by the site (the publisher blocks AI fetchers). We did **not** work around that (principle 6: we respect a
publisher's opt-out). Counting covers is fine under copyright; **we never store or republish cover images**, only
the date, the outlet, the person's name and a link.

### 1a. Covers of political news magazines

| Outlet | Lang | Fetchable today? | Archive / how far back | Person in text or only in the image? |
| --- | --- | --- | --- | --- |
| TIME | EN | Yes: [time.com/magazine](https://time.com/magazine/) has issue pages and a "browse by year" | Back to 1923 | Mostly image only on time.com. Wikipedia keeps a text table: [List of covers of Time magazine (2020s)](https://en.wikipedia.org/wiki/List_of_covers_of_Time_magazine_(2020s)), but today it **stops at 29 Dec 2025** (about a year behind) |
| The Economist | EN | **Refused** (economist.com) | Has a cover archive, but we cannot read it | n/a |
| Newsweek | EN | Yes: [newsweek.com/archive](https://www.newsweek.com/archive) | Cover images with dates, Apr–Dec 2026 on the first page, "load more" | **Image only** (only the latest issue had a text headline) |
| The Spectator | EN | Partly: [current issue](https://spectator.com/magazine/12-12-2026/) yes; "past issues" link returned 404 | Separate [archive.spectator.co.uk](https://archive.spectator.co.uk/) not tested | Headline text for the current issue only |
| New Statesman | EN | **Yes, best case**: [newstatesman.com/cover-story](https://www.newstatesman.com/cover-story) | 8 cover stories Sep–Nov 2026 on page 1, more behind "see more" | **Text**: headline names the person (Burnham 3, Farage 1, Rooney 1 in Sep–Nov 2026) |
| Maclean's | EN | **No** (HTTP 403) | n/a | n/a |
| L'Express, Le Point, L'Obs, Marianne, Paris Match | FR | **All refused** | n/a | n/a |
| Aggregators: Zinio, PressReader | both | Zinio yes, PressReader empty page | Zinio lists the last ~10 issues of TIME with dates | **No cover subject**; Zinio's article list for TIME's 23 Nov 2026 issue did not mark a cover story |

### 1b. Top magazines per domain

| Domain | Outlet | Fetchable today? | Notes |
| --- | --- | --- | --- |
| Economy | The Economist | Refused | as above |
| Economy | Forbes | Yes | Covers not tested; annual lists are (see 1c) |
| Economy | Fortune | Yes: [fortune.com/section/magazine](https://fortune.com/section/magazine/) | Articles by date; **no link between an article and the cover** |
| Economy | Bloomberg Businessweek | Not tested | Paywalled site; likely refused |
| Economy | Challenges | **Refused** | |
| Economy | Les Echos week-end | Not tested (Les Echos group sites likely refuse, like the others) | |
| Science, tech, culture, sport | e.g. Nature, Wired, L'Équipe | Not tested | Our "other" bucket is mostly heads of institutions, not stars; see 2, step 2 |

### 1c. Annual lists

| List | Fetchable today? | Latest edition | Notes |
| --- | --- | --- | --- |
| TIME Person of the Year | Yes: [time.com/person-of-the-year-2026](https://time.com/person-of-the-year-2026/) | 2026: **Dario Amodei** (Anthropic), announced 10 Dec 2026 | One person a year. Conflict of interest: see section 5 |
| TIME100 | Partly | 2026, April ([how we chose](https://time.com/article/2026/04/15/time100-how-we-chose/)); the full-list URL we guessed returned 404 | 100 names a year, 5 categories (Leaders, Titans, …) |
| Forbes World's Most Powerful Women | Partly: [forbes.com/lists/power-women](https://www.forbes.com/lists/power-women/) | 2026, published 7 Dec 2026 | The page showed only 4 profiles; the full list is behind a link |
| Forbes World's Most Powerful People | No | Forbes stopped this list after 2018 (from memory, not checked today) | Do not use |
| Le Point / Challenges rankings | Refused | n/a | |
| French popularity polls (YouGov for HuffPost, Odoxa, Toluna Harris, Elabe, Ifop) | Public PDFs found by search, e.g. [YouGov/HuffPost Jan 2026](https://d3nkl3psvxxpe9.cloudfront.net/documents/R%C3%A9sultats_YouGov_pour_le_HuffPost_Personnalit%C3%A9s_Nets_Janvier_2026_001_09.01.2026.pdf) | Monthly | France only, and the pollster picks who is tested. Usable as a **French cross-check**, not as a score |

### 1d. Attention signals

| Signal | Fetchable today? | How far back | Notes |
| --- | --- | --- | --- |
| **Wikipedia page views** (Wikimedia REST API) | **Yes**, free, no account | Per article, monthly, from **July 2015**; plus each month's top 1,000 pages per language | Same measure in both languages. FR and EN are separate wikis, so FR/EN balance is built in. **Rate limits:** after about 60 fast calls we were blocked (HTTP 429) for a while. A slow agent (one call every 2–3 s) works. For regular use Wikimedia asks for a User-Agent with a contact; the founder decides which contact to give (we did not send any personal detail) |
| **Wikidata** (roles, occupations, offices held) | Yes, same rate limits | Live | Used to sort people into buckets and to drop non-public people |
| GDELT news mentions | **Not today**: "limit requests to one every 5 seconds" on both tries | DOC API covers about the last 3 months | Free, no account. Possible later as a second attention signal; not needed for version 1 (principle 5) |

**What this means.** Covers are an **editorial** signal (what editors chose), page views an **attention** signal
(what readers looked up). Only the second can be fetched reliably, in both languages, for 12 months, today.

---

## 2. Proposed method (rerunnable, five steps)

Run once a month, on the 1st, for the 12 full months before it. Each step is mechanical. Where a step needs
judgment it says so and leaves it to the founder.

**What the demo taught us first.** The first version found people from Wikipedia's most-read pages and sorted
them by their Wikidata occupations. It failed, in an instructive way (details in section 3): the "politics" list
was full of actors and footballers (Wikidata records Messi's UNICEF goodwill role as a "position held"), and the
"economy" list was Rihanna, Kylie Jenner and Dwayne Johnson. Business leaders and heads of institutions are almost
never among the 1,000 most-read pages. So **who is in the pool is decided by the seat they hold, not by fame**.
Fame only ranks people inside the pool. This is also fairer (principle 3): the pool is the same kind of seat
everywhere, whatever the person's side.

**Step 1. Build the pool from seats (one fixed list per bucket, set once by the founder, reviewed yearly).**
- **Politics:** in France, the UK, the US and Canada (the four countries of the 2026-12-10 note): head of state,
  head of government, cabinet ministers, leaders of parties with seats, declared candidates for the next national
  election, mayors of the capital and of the largest cities, heads of the largest regions/states/provinces. Plus a
  short international list: heads of state or government of the G20 and of the EU institutions, the UN
  Secretary-General, the NATO Secretary-General.
- **Economy:** chief executives and chairs of the companies in the CAC 40, FTSE 100, S&P/TSX 60 and the 30 largest
  US companies; heads of the IMF, World Bank, WTO and OECD; heads of the main employer and union federations.
  (Central bank governors are in the pool, but gate G9 already keeps their technical forecasts out.)
- **Other:** heads of a short list of bodies in health, science, space, climate, sport, religion and technology:
  WHO, IPCC, CERN, NASA, ESA, CNES, IOC, FIFA, UEFA, the Catholic Church, and similar. Open question for the
  founder: do heads of AI and tech companies go to "economy" (their role) or "other" (their topic)? The demo puts
  them in "economy".
- **How the agent fills it:** one Wikidata query per bucket ("current holder of these offices", "current chief
  executive of companies in this index", "current head of these bodies"), plus a check against the official page
  of each seat when Wikidata has no current holder. A seat with no holder found is written as "not found".

**Step 2. Add the people who are hot but have no seat (discovery, as a watch list).**
- For each of the last 12 months, fetch Wikipedia's top 1,000 pages for `fr.wikipedia` and `en.wikipedia`.
- Keep living people whose Wikidata occupation is "politician" or who head an organization, and who are **not**
  already in the pool. Today this catches, for example, Zohran Mamdani (New York) and Péter Magyar (Hungary).
- They go on a separate **watch list** for the founder, not into the ranking. Entertainers and athletes are not
  added however famous (gate G1); a private individual in the news is never added.

**Step 3. Eligibility (gate G1, mechanical).** Living; holds or held the seat in the last 12 months; has a
Wikipedia article in French or English (so an ordinary reader can look them up). Former holders stay for 12 months
after leaving, which also feeds the handover dossiers.

**Step 4. Score attention, balanced between French and English.**
- For each candidate, fetch the 12 monthly view counts in each language (`user` traffic only, no bots).
- Take the **median** month, not the total. A person who was looked up all year beats a one-week spike.
- Within each bucket, turn the FR median into a percentile rank, and the EN median into a percentile rank.
- **Score = the average of the two ranks.** A person with no French article gets 0 for French.
- Because ranks are used and not raw counts, the English wiki (much bigger) cannot drown the French one.

**Step 5. Editorial check (covers and lists).**
- Keep a small log: date, outlet, person, link. It is filled only from sources an agent can read as text: today,
  the New Statesman cover-story page, TIME's text table on Wikipedia when it catches up, TIME Person of the Year,
  TIME100 and the Forbes lists.
- Per person, count the number of **different outlets** in the 12 months, at most 1 point per outlet, whatever
  the number of covers. This is the **cap per person**: one magazine's obsession counts once.
- Show it next to the score. Use it to break ties, and to flag two cases for the founder:
  - high attention, no editorial mention: often a one-off scandal or a celebrity;
  - editorial mentions, low attention: a person editors think matters before readers do.
- It **never** changes the score by itself. With today's sources it would be English-only, and adding it to the
  score would tilt the list towards British and American picks (principle 3).

**Output, every month.** One file per run, three ranked lists (politics, economy, other), top 30 each. Each row has:
name, bucket, FR and EN median monthly views, score, outlets count, and links (the two Wikipedia pages, the two
page-view graphs, the editorial entries). Plus the list of who **entered** and **left** the top 30 since last month.

**How it feeds step 2.** The founder picks from the top of each list, in the ratio 5 politics : 3 economy : 2
other. Each pick then goes through the claim gates. A person the founder skips stays on the list and is shown again
next month; nothing is removed by the machine.

**How often.** Monthly is enough: the score uses a 12-month window, so a weekly rerun would barely move. A
**handover** or an election (see the 2026-12-10 note) triggers its own dossier and does not wait for this list.

**Cost.** No account, no fee, no new dependency (Node's built-in `fetch`). About 600 page-view calls per run
(300 people × 2 languages). Wikimedia limits unidentified clients hard: today that took over an hour of waiting.
Run it unattended overnight, cache results on disk, and give Wikimedia a proper User-Agent with a contact (the
founder chooses which).

---

## 3. Demo run (DRAFT, 11 Dec 2026)

**This is a draft, not a pick.** Window: Dec 2025 – Nov 2026. Data: Wikimedia page views (`user` traffic only)
and Wikidata, fetched today. Medians are "a typical month". Score = average of the FR and EN percentile ranks
inside the bucket's pool (1.00 = top in both). To check any row: page-view graph at
`https://pageviews.wmcloud.org/?project=en.wikipedia.org&agent=user&start=2025-12&end=2026-11&pages=<Title>`
(swap `en` for `fr`); the ID column links to the person's Wikidata entry.

**What was and was not done today.**
- **Editorial column: not filled.** The only cover/list sources we could read as text were one New Statesman page
  (8 cover stories, Sep–Nov 2026), TIME's Person of the Year, and a partial TIME100. That is one or two English
  outlets: too thin to show as a column. Not guessed.
- **Rate limits slowed everything.** Wikimedia blocked us (HTTP 429) several times; GDELT refused twice. The run
  took about 2.5 hours of mostly waiting. A monthly run at a slow pace is fine; an interactive one is not.
- **The politics pool is not yet seat-based.** Building the full seat list for four countries is step 1's one-off
  job for the founder. For the demo, the politics pool is the 108 living people with Wikidata occupation
  "politician" who were most read in FR or EN. So it shows people with **no current seat**; the last column marks
  them, from my own knowledge, to be checked.
- **Economy pool:** current chief executives of companies recorded on Wikidata as in the CAC 40, FTSE 100 or Dow
  Jones (151 people). Wikidata's index membership is not date-checked, and Tesla, OpenAI and Anthropic are not in
  those indexes, so Musk, Altman and Amodei are missing. That is a gap in the pool, not a judgment.
- **Other pool:** current heads of 10 example bodies (WHO, IPCC, CERN, NASA, ESA, CNES, IOC, FIFA, UEFA, Catholic
  Church). 8 found; **ESA and CNES returned no current head** on Wikidata.

### Politics (pool 108; top 20)

| # | Person | FR median | EN median | Score | ID | Seat in last 12 months? (to verify) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Donald Trump | 132k | 1.3M | 1.00 | [Q22686](https://www.wikidata.org/wiki/Q22686) | Yes |
| 2 | Elon Musk | 69k | 690k | 0.94 | [Q317521](https://www.wikidata.org/wiki/Q317521) | Unclear: under a seat rule he is "economy" (Tesla, SpaceX) |
| 3 | Clint Eastwood | 53k | 403k | 0.86 | [Q43203](https://www.wikidata.org/wiki/Q43203) | **No**, former mayor: step 3 removes him |
| 4 | Vladimir Putin | 55k | 331k | 0.86 | [Q7747](https://www.wikidata.org/wiki/Q7747) | Yes |
| 5 | Emmanuel Macron | 125k | 200k | 0.86 | [Q3052772](https://www.wikidata.org/wiki/Q3052772) | Yes |
| 6 | Charles III | 44k | 485k | 0.86 | [Q43274](https://www.wikidata.org/wiki/Q43274) | Yes, but a monarch makes few checkable promises |
| 7 | Barack Obama | 34k | 506k | 0.81 | [Q76](https://www.wikidata.org/wiki/Q76) | **No** |
| 8 | Zohran Mamdani | 31k | 611k | 0.78 | [Q28034971](https://www.wikidata.org/wiki/Q28034971) | Yes (mayor of New York) |
| 9 | Ronaldinho | 53k | 186k | 0.78 | [Q39444](https://www.wikidata.org/wiki/Q39444) | **No** (footballer with a party card) |
| 10 | Arnold Schwarzenegger | 36k | 355k | 0.78 | [Q2685](https://www.wikidata.org/wiki/Q2685) | **No** |
| 11 | Benjamin Netanyahu | 28k | 464k | 0.76 | [Q43723](https://www.wikidata.org/wiki/Q43723) | Yes |
| 12 | Jordan Bardella | 127k | 47k | 0.74 | [Q40655898](https://www.wikidata.org/wiki/Q40655898) | Yes (party leader) |
| 13 | Giorgia Meloni | 44k | 181k | 0.73 | [Q451791](https://www.wikidata.org/wiki/Q451791) | Yes |
| 14 | JD Vance | 24k | 415k | 0.72 | [Q28935729](https://www.wikidata.org/wiki/Q28935729) | Yes |
| 15 | Jean-Luc Mélenchon | 123k | 29k | 0.69 | [Q5829](https://www.wikidata.org/wiki/Q5829) | Yes (party leader) |
| 16 | Joe Biden | 19k | 373k | 0.68 | [Q6279](https://www.wikidata.org/wiki/Q6279) | **No**, but in the Biden → Trump handover dossier |
| 17 | George W. Bush | 19k | 328k | 0.67 | [Q207](https://www.wikidata.org/wiki/Q207) | **No** |
| 18 | Sarah Knafo | 236k | 15k | 0.67 | [Q82637284](https://www.wikidata.org/wiki/Q82637284) | Yes (MEP) |
| 19 | Gabriel Attal | 82k | 24k | 0.67 | [Q30339350](https://www.wikidata.org/wiki/Q30339350) | Yes (party leader) |
| 20 | Pete Hegseth | 16k | 429k | 0.66 | [Q7172014](https://www.wikidata.org/wiki/Q7172014) | Yes |

Further down: Marine Le Pen 21, Keir Starmer 22, Xi Jinping 23, Raphaël Glucksmann 25, Édouard Philippe 27,
Andy Burnham 29, Sébastien Lecornu 36, Bruno Retailleau 42. **Not in the pool at all:** Mark Carney, Nigel Farage,
Volodymyr Zelensky, Friedrich Merz. That is the clearest argument for a seat-based pool: discovery by fame missed the
Canadian prime minister.

### Economy (pool 151; top 12)

| # | Person | Seat | FR median | EN median | Score | ID |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Bernard Arnault | LVMH (CAC 40) | 61k | 78k | 0.99 | [Q32055](https://www.wikidata.org/wiki/Q32055) |
| 2 | Jensen Huang | Nvidia (Dow) | 8k | 208k | 0.99 | [Q305177](https://www.wikidata.org/wiki/Q305177) |
| 3 | John Ternus | Apple (Dow) | 3k | 61k | 0.96 | [Q106028933](https://www.wikidata.org/wiki/Q106028933) |
| 4 | Jamie Dimon | JPMorgan Chase (Dow) | 2k | 79k | 0.95 | [Q922169](https://www.wikidata.org/wiki/Q922169) |
| 5 | Satya Nadella | Microsoft (Dow) | 2k | 59k | 0.94 | [Q7426870](https://www.wikidata.org/wiki/Q7426870) |
| 6 | Chris Kempczinski | McDonald's (Dow) | 1k | 21k | 0.90 | [Q73426541](https://www.wikidata.org/wiki/Q73426541) |
| 7 | Josh D'Amaro | Disney (Dow) | 0.8k | 27k | 0.90 | [Q69598904](https://www.wikidata.org/wiki/Q69598904) |
| 8 | Andy Jassy | Amazon (Dow) | 0.9k | 24k | 0.89 | [Q41812531](https://www.wikidata.org/wiki/Q41812531) |
| 9 | Yannick Bolloré | Vivendi (CAC 40) | 6k | 3k | 0.89 | [Q3571729](https://www.wikidata.org/wiki/Q3571729) |
| 10 | Antonio Filosa | Stellantis (CAC 40) | 2k | 6k | 0.89 | [Q134594834](https://www.wikidata.org/wiki/Q134594834) |
| 11 | Guillaume Faury | Airbus (CAC 40) | 3k | 3k | 0.89 | [Q33158035](https://www.wikidata.org/wiki/Q33158035) |
| 12 | Marc Benioff | Salesforce (Dow) | 0.6k | 24k | 0.88 | [Q1521908](https://www.wikidata.org/wiki/Q1521908) |

No FTSE 100 chief executive is in the top 12. Patrick Pouyanné (TotalEnergies) is 16th. Business leaders get far
less attention than politicians (Arnault's 61k a month in French is half of Macron's), so the economy bucket's
ranking is mostly decided by small numbers.

### Other (pool 8 of 10 bodies)

| # | Person | Seat | FR median | EN median | Score | ID |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Pope Leo XIV | Catholic Church | 53k | 326k | 1.00 | [Q6109517](https://www.wikidata.org/wiki/Q6109517) |
| 2 | Gianni Infantino | FIFA | 13k | 55k | 0.86 | [Q124138](https://www.wikidata.org/wiki/Q124138) |
| 3 | Jared Isaacman | NASA | 2k | 49k | 0.64 | [Q6160001](https://www.wikidata.org/wiki/Q6160001) |
| 4 | Aleksander Čeferin | UEFA | 2k | 8k | 0.57 | [Q26819142](https://www.wikidata.org/wiki/Q26819142) |
| 5 | Kirsty Coventry | IOC | 1k | 16k | 0.50 | [Q274009](https://www.wikidata.org/wiki/Q274009) |
| 6 | Tedros Adhanom Ghebreyesus | WHO | 0.8k | 8k | 0.29 | [Q16196017](https://www.wikidata.org/wiki/Q16196017) |
| 7 | Mark Thomson | CERN | 0 (no FR article) | 1.4k | 0.07 | [Q47487723](https://www.wikidata.org/wiki/Q47487723) |
| 8 | James Skea | IPCC | 0.1k | 0.3k | 0.07 | [Q20027894](https://www.wikidata.org/wiki/Q20027894) |

**What the first attempt (fame-based discovery) produced, for the record.** Using "most-read living people" plus
Wikidata occupations, the "economy" list was Rihanna, Elle Fanning, Jensen Huang, Ben Affleck, Dario Amodei; the
"other" list was Timothée Chalamet, Pope Leo XIV, Gianni Infantino, Lady Gaga (Wikidata records MET Gala co-chairs
as heads of an organization). That is why step 1 is now seat-based.

**Scripts and raw output** (session scratchpad, not in the repo; they will be cleared eventually):
`C:\Users\gaoyi\AppData\Local\Temp\claude\s\938607341817\scratchpad\people-v4.mjs` (the seat-based demo),
`...\people-v2.mjs` (discovery), and `...\out\people-v4.json` (full ranked output).

---

## 4. What an agent with little judgment needs

- The two scripts used for the demo (kept outside the repo for now, in the session scratchpad; a developer would
  put them in `src/` only if the founder approves the method) and a cache folder.
- The two occupation lists (bucket and exclusion) as plain data, so a change is one line and visible in review.
- A rule for when a source fails: **write "not fetched" in the output; never fill a count from memory.**
- Monthly output in `data/people/YYYY-MM.json` (local only, principle 8), and a short summary for the board.

---

## 5. Objections and risks (principle 6)

**Covers are editorial choices, and skewed.**
- Sensational and incumbent-heavy: TIME put Trump on 3 covers in 2025 and no other person on more than 1; it has
  put him on 56 in total, a record ([search summary of TIME's own count](https://legalunitedstates.com/new-cover-of-time-magazine/)).
- Anglo-American: the French titles we wanted all refused automated reading, so a cover count today would be
  **English-only**. That breaks the FR/EN balance the site is built on.
- Left/right: the outlets we can read (New Statesman, left; Spectator, right; TIME and Newsweek, centre) are all
  British or American. The French left/right pair (L'Obs, Marianne / Le Point, L'Express) is the part we cannot get.
- **Guards in this method:** covers never enter the score; one point per outlet, not per cover; both languages
  ranked separately; the log shows which outlets were read, so a gap is visible.

**Page views are not neutral either.**
- They follow scandals, deaths and viral moments. Guards: the median month, not the total; the editorial flag
  "high attention, no editorial mention".
- English Wikipedia readers are worldwide, so US figures rank high there. Guard: the French rank counts as much
  as the English one.
- Wikipedia can be gamed (bots, campaigns). Guard: `user` traffic only; a sudden jump that the other language does
  not show is flagged.

**Seat lists are a choice too.** Whoever writes the seat lists decides who can appear. Guards: the lists are
written as kinds of seat ("head of government", "chief executive of a CAC 40 company"), never as names; they are the
same kind of seat in every country; they are published with the method; the watch list shows who is hot but left
out, so a gap is visible.

**Small countries and Canada are easy to miss.** Page views follow big audiences. In the demo, the fame-based pool
missed Canada's prime minister. Seat lists fix inclusion, but ranking will still put Canadian figures low. If
Canada matters to the site, the founder may want a per-country minimum (for example, the head of government of
each covered country is always shown, whatever the rank).

**Rankings move little in economy and other.** Most business and institution heads get a few thousand views a
month, so a single news story can reorder them. Treat those two lists as alphabetical-in-tiers rather than exact
ranks.

**"Hot" is not "makes checkable claims".**
- Many of the most looked-up people are famous for who they are, not for what they promise. The eligibility filter
  only removes the obvious cases.
- The real test stays in the claim gates: own words, measurable, dated, settleable, plain language. A person high
  on the list who makes no checkable claim simply produces no record. That is a valid outcome, and the list should
  say so rather than hunt for a claim (principle 3: one ruler, no target).

**Conflict of interest.** KANVERIFY runs on Anthropic's models. TIME's Person of the Year 2026 is Anthropic's
chief executive, and Anthropic people appear in the TIME100. If any Anthropic person is picked, the choice and
every verdict on their claims need a written conflict note and a check by the founder or a non-Claude reviewer
(principles 3 and 8). The same applies to any AI company whose model is used as a juror.

**Respecting refusals.** We could likely read the French sites with a plain browser-like request. We did not, and
recommend not to: a publisher that blocks AI fetchers has said no. If French covers matter, the clean routes are a
licence or a paid press-review service, both outside "self-funded and simple" for now.

**Disagreement with the brief.** The founder asked for covers counted and weighted by reach. The evidence today
says this would be sparse, English-only and not automatable, so I propose page views as the score and covers as a
check. If the founder still wants covers in the score, the cheapest honest version is: an agent reads cover images
(counting only, never stored) from the outlets that allow it, and the French side stays marked "not available".
