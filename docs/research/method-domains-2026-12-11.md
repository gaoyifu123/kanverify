# How we decide the domains: a method an agent can rerun (research, 2026-12-11)

Research agent, for the coordinator and the founder. **This is a proposal. Section 4 is a draft, not a decision.**
It covers only "Topics, step 1: a method to decide the domains". People are handled by another agent; choosing the
hottest issues inside each domain is step 2. It builds on `docs/research/selection-mechanism-2026-12-10.md`
(topic → event → claims, handovers, weekly news scan, plain-language gate) and does not repeat it.

## Summary (one screen)

- **The question.** Which domains (big subject areas) should the site lead with, split politics : economy : other =
  5 : 3 : 2?
- **The method in one line.** Ask what **citizens** say matters (free, recurring polls in France, the UK, the US and
  Canada), check it against how **newsrooms** divide their coverage, and pick **10 lead domains**: 5 politics,
  3 economy, 2 other.
- **How it scores.** A domain earns 1 point for each country where it is in the latest poll's top 5 (0 to 4 points).
  Ties are broken by how many of 7 major newsrooms have a section for it. A tie that is still left goes to the
  founder as one button.
- **Buckets are fixed in advance.** Each of our 20 domain codes belongs to one bucket, written in a table (section 3).
  The agent never decides the bucket on the day (principle 3: one ruler).
- **The 20 codes stay.** All claims can still use any code. "Lead domain" only says where we look first for topics.
- **Reruns.** Every quarter (first Monday of January, April, July, October) and after a national election in a
  covered country. A lead domain is dropped only after **two runs in a row** with 0 points, so the site does not
  jump about.
- **Draft result (first run, December 2026):**
  - **Politics (5):** immigration, foreign affairs, defence, internal security, institutions.
  - **Economy (3):** economy (incl. cost of living), housing, and one of employment / energy (a tie: your choice).
  - **Other (2):** health, environment.
- **Biggest risks.** Polls differ by country and the US data is thin; "cost of living" is both politics and economy;
  the 5:3:2 mix may not match where checkable claims are. See section 6.
- **What you decide.** Approve the bucket table (section 3) once; then one button per quarter if there is a tie.

## 1. How others define domains

Status of each source: **fetched** = read on 2026-12-11; **search** = from a search-engine summary, not the page
itself; **memory** = from general knowledge, the page could not be fetched today (news sites refused automated
fetches). Anything marked search or memory must be checked by the agent on the next run.

### 1a. What citizens say matters (polls)

| Source | What it is | Cadence, cost | What it offers us | Status |
| --- | --- | --- | --- | --- |
| [Ipsos What Worries the World](https://www.ipsos.com/en/global-opinion-polls/what-worries-world-poll) | About 30 countries incl. France, GB, US, Canada; people pick their top worries from a fixed list (~18 items: inflation, crime and violence, poverty and inequality, unemployment, corruption, taxes, health care, immigration control, climate change, education, terrorism, ...) | Monthly, free summary; full PDF | **One list, same wording in all four countries.** The best single input. The PDF could not be read today (no PDF tool on this machine) | search (Nov 2026 page); memory (item list) |
| [Ipsos Issues Index](https://www.ipsos.com/en-uk/topic/issues-index) (UK) | Open question: "most important issues facing Britain", coded | Monthly, free | Long UK series since 1974 | fetched ([Nov 2026](https://www.ipsos.com/en-uk/node/1088391)) |
| [Gallup Most Important Problem](https://news.gallup.com/poll/1675/most-important-problem.aspx) (US) | Open question, coded into economic and non-economic problems | Monthly, free | The standard US series | page fetched but tables did not render; figures from search |
| [Gallup World's Most Important Problem](https://www.gallup.com/analytics/701519/worlds-most-important-problem-report.aspx) | 107 countries, 2026 | Yearly | Global check: median 23% name the economy | search |
| [Standard Eurobarometer](https://europa.eu/eurobarometer/) (EU) | "Two most important issues facing (our country)", fixed list: rising prices/cost of living, economic situation, immigration, health and social security, housing, unemployment, crime, terrorism, defence and foreign affairs, environment and climate, energy supply, taxation, pensions, education, government debt | Twice a year, free | The official EU series; covers France; list is close to our codes. Trend file: [GESIS](https://www.gesis.org/en/eurobarometer-data-service/overview/eb-trends-trend-files/list-of-trends/polit-issues-national) | search (EB105 fieldwork 12 March to 5 April 2026); the official France table was not reached |
| [YouGov Europe tracker](https://yougov.com/en-gb/articles/54878-europe-public-opinion-tracker-top-national-issues) | Top 2 of 14 issues in 6 European countries incl. France and Britain | Regular, free | Free France figures when Ipsos's PDF cannot be read | fetched (fieldwork 10 to 21 Sept 2026) |
| Canada: [Ipsos Canada](https://www.ipsos.com/en-ca), Abacus, Nanos, Angus Reid | Top-issue polls | Frequent, free summaries | No single official series; use Ipsos WWW (Canada column) first | search |

### 1b. How newsrooms divide coverage (sections)

Seen from memory; the sites refused automated fetches today. To be checked on the first real run (if a site refuses,
use its latest copy on the Internet Archive).

| Outlet | Main sections (as remembered) |
| --- | --- |
| Le Monde | International, Politique, Société, Économie, Planète, Sciences, Santé, Culture, Sport, Idées, Pixels (tech) |
| Le Figaro | Politique, International, Société, Économie (Le Figaro Économie, incl. Emploi, Immobilier), Santé, Culture, Sport |
| Libération | Politique, International, Société, Économie, Environnement, Culture, Idées et débats |
| BBC News | UK, World, Business, Politics, Health, Science/Climate, Technology, Culture |
| The New York Times | World, U.S. (Politics), Business (Economy), Climate, Health, Science, Tech, Arts, Sports |
| The Economist | Leaders, Britain, Europe, United States, Americas, Middle East and Africa, Asia, China, International, Business, Finance and economics, Science and technology, Culture |
| Reuters | World, Business (incl. Energy), Markets, Sustainability, Legal, Technology |

What this tells us: every outlet splits first into **politics / world / economy**, then **society, health,
science-climate, culture, sport**. Immigration, defence, housing and crime are almost never top sections; they are
tags inside Politics or Société. So **sections confirm the three buckets but are too coarse to rank domains**. We use
them only to break ties.

### 1c. Standard lists (for naming, not ranking)

| Source | What it is | What it offers us | Status |
| --- | --- | --- | --- |
| [IPTC Media Topics](https://www.iptc.org/std/NewsCodes/treeview/mediatopic/mediatopic-en-GB.html) | The news industry's shared topic list: 17 top-level topics, ~1,400 terms (politics and government; economy, business and finance; labour; conflict, war and peace; crime, law and justice; health; education; environment; society; science and technology; arts, culture, entertainment and media; ...) | A neutral naming and a **ready rule for buckets**: its top level already separates politics, economy, labour and the rest | fetched (partly) |
| [Comparative Agendas Project codebook](https://www.comparativeagendas.net/pages/master-codebook) | Political scientists' 21 major topics used to code laws, speeches and party pledges (Macroeconomics, Health, Labor, Education, Environment, Energy, Immigration, Law and Crime, Social Welfare, Housing, Defense, Technology, International Affairs, Government Operations, Culture, ...) | **Our 20 codes are almost the same list.** Good support that the codes are a standard ruler, not our invention | fetched |
| [UN Sustainable Development Goals](https://sdgs.un.org/goals) | 17 goals with 2030 targets | Useful for long-horizon claims (> 5 years) in environment, health, education; too broad for politics | memory |
| Ministry portfolios (French government, UK cabinet, US departments, Canadian cabinet) | How states divide work | Confirms our codes (each code has a ministry in most countries); changes with each reshuffle, so not a stable ruler | memory |
| [Polimètre](https://www.ulaval.ca/en/about-us/media-centre/press-releases/press-releases-2018/official-launch-legault-polimeter-251-promises-track) (Université Laval), [PolitiFact Trump-O-Meter](https://www.politifact.com/article/2017/jan/17/trump-o-meter-tracking-102-promises-made-donald-tr/) | Promise trackers; promises grouped by policy area / subject tag | Shows promise trackers use ministry-like areas, not three buckets | memory |

## 2. The method (rerun with little judgment)

### Inputs (latest wave available on the run date; write the wave date next to every number)

| Country | Poll, in order of preference |
| --- | --- |
| France | Ipsos What Worries the World (France), else YouGov Europe tracker, else Standard Eurobarometer (France) |
| UK | Ipsos Issues Index |
| US | Gallup Most Important Problem |
| Canada | Ipsos What Worries the World (Canada), else the most recent Abacus/Nanos/Angus Reid top-issue poll |

Plus: the 7 newsroom section lists (1b).

### Steps

1. **Read** each country's latest poll. Write down its top 5 items with % and the wave date.
2. **Translate** each item into our domain codes with the fixed table below. One item can give more than one code only
   where the table says so.
3. **Score.** Each domain gets 1 point per country where it appears in the top 5 (0 to 4).
4. **Bucket.** Look up each domain's bucket in the bucket table (section 3). Never decide it on the day.
5. **Pick per bucket,** highest score first: **5 politics, 3 economy, 2 other** (10 lead domains).
6. **Ties:** first, the domain named by more of the 7 newsrooms as a section or sub-section; second, the previous
   run's choice stays. If still tied, it goes to the founder as one choice on the board.
7. **Keep steady:** a lead domain from the last run stays if it scored 0 only once; it is dropped after two runs in a
   row at 0.
8. **Write** `docs/research/domains-YYYY-MM-DD.md`: one table per bucket (domain, points, evidence lines: poll, wave,
   rank, %; sections count), what changed since the last run and why. Add one item to the board for the founder.

### Item → code table (fixed; extend only by adding rows)

| Poll item (any wording of it) | Code |
| --- | --- |
| Inflation, rising prices, cost of living, economy, economic situation, interest rates, government debt | economy |
| Taxes, taxation | tax |
| Unemployment, jobs, wages | employment |
| Housing, rent, housing affordability | housing |
| Energy supply, energy prices, fuel | energy |
| Immigration, immigration control, asylum | immigration |
| Crime, crime and violence, terrorism | security |
| Defence, war, defence and foreign affairs | defence **and** foreign_affairs |
| Foreign affairs, relations with the US / Trump, trade war | foreign_affairs |
| Government, politicians, leadership, corruption, democracy, extremism | institutions |
| Justice system, courts, prisons | justice |
| Health care, NHS, health and social security | health |
| Poverty, inequality, pensions, social programmes, welfare | social |
| Education, schools | education |
| Climate change, environment, pollution | environment |
| Moral decline, other, don't know | (none) |

### Cadence

- **Quarterly**, first Monday of January, April, July and October (polls move slowly; a monthly rerun would mostly
  repeat itself).
- **Also** within two weeks after a national election or change of head of government in a covered country.
- The **weekly news scan** (selection-mechanism doc, section 6) handles hot events; it does not change the domains.

### What the founder does

Approve the bucket table once. Each quarter, at most one button if a tie is left. Everything else is automatic
(principle 7).

## 3. Our 20 codes: bucket and verdict (keep, merge, add)

Rule for the bucket: politics = how power is held and used, at home and abroad (IPTC "politics and government",
"conflict, war and peace", "crime, law and justice"); economy = money, prices, jobs, production (IPTC "economy,
business and finance", "labour"); other = everything else. Codes marked * are borderline; the founder's approval of
this table settles them.

| Code | Bucket | Verdict (principle 5) |
| --- | --- | --- |
| institutions | politics | Keep. Polls' "government / corruption / leadership" lands here. |
| foreign_affairs | politics | Keep. Ukraine, US relations, trade disputes as diplomacy. |
| defence | politics | Keep separate from foreign_affairs: defence spending pledges (NATO targets) are among the most checkable long-horizon claims. |
| security | politics | Keep. Crime is top 5 in France in some polls. |
| justice | politics | Keep; never scores alone in polls. Could merge into security later if it stays empty; not now (no published claims to move). |
| immigration* | politics | Keep. IPTC files migration under society, but every poll and newsroom treats it as politics. |
| economy | economy | Keep. Holds inflation and cost of living, the top item in all four countries. Do **not** add a separate "cost of living" code: it would split the biggest domain in two. |
| tax* | economy | Keep. Budget pledges are checkable; can be political too. |
| employment | economy | Keep. |
| housing* | economy | Keep. Polls ask about affordability (a price). |
| energy* | economy | Keep. Energy prices; long-horizon energy-mix pledges stay here too. |
| agriculture | economy | Keep; IPTC puts it under economy. Low priority. |
| health | other | Keep. |
| education | other | Keep. |
| environment | other | Keep. |
| social* | other | Keep. Pensions could be economy; left in other so "other" is not only health and environment. |
| transport | other | Keep; low priority. |
| digital | other | Keep; holds governments' AI pledges (2027 roadmap Q4). |
| culture | other | Keep; low priority. |
| other | other | Keep as the catch-all. |

**Add nothing, merge nothing.** Every poll item maps to an existing code, and the codes match the CAP academic list.
The only candidate merge (justice into security) is not worth a schema change today.

Counts per bucket: politics 6, economy 6, other 8 (incl. "other"). The 5:3:2 ratio is applied to the **lead
domains** and later to **published claims**, not to the number of codes.

## 4. First run (demo) — DRAFT FOR THE FOUNDER

Run date 2026-12-11. Several numbers come from search summaries, not the original pages; they are marked. The US
input is weak (no Gallup figures found after July 2026).

### Poll inputs

| Country | Poll and wave | Top items (%) | Status |
| --- | --- | --- | --- |
| France | YouGov Europe tracker, 10 to 21 Sept 2026 | economy 54, immigration 25, health 25, environment 19, crime 12 | fetched |
| France (cross-check) | Ipsos WWW, June 2026 | inflation 38, crime and violence 38 (joint first) | search |
| UK | Ipsos Issues Index, 4 to 10 Nov 2026 | immigration 37, inflation and prices 37, economy 31, defence and foreign affairs 18, NHS 17 | fetched |
| US | Gallup MIP, Feb and July 2026 | government / politics 29 (Feb, top item); economic problems net 28 (July) | search; rest of top 5 not found |
| Canada | Abacus, early Nov 2026 (top 3 of a list) | cost of living 63, economy 38, Trump and his administration 38, housing 33 | search, not checked against Abacus |
| Canada (cross-check) | Ipsos WWW, Nov 2026 | inflation 54 | search |
| EU (cross-check) | Eurobarometer 104, autumn 2025 | rising cost of living 31 (EU average, top item); immigration 15 | search |

### Scores (1 point per country in its top 5)

| Code | FR | UK | US | CA | Points | Bucket |
| --- | --- | --- | --- | --- | --- | --- |
| economy | 1 | 1 | 1 | 1 | **4** | economy |
| immigration | 1 | 1 | ? | 0 | **2** | politics |
| foreign_affairs | 0 | 1 | ? | 1 | **2** | politics |
| health | 1 | 1 | ? | 0 | **2** | other |
| defence | 0 | 1 | ? | 0 | **1** | politics |
| security | 1 | 0 | ? | 0 | **1** | politics |
| institutions | 0 | 0 | 1 | 0 | **1** | politics |
| environment | 1 | 0 | ? | 0 | **1** | other |
| housing | 0 | 0 | ? | 1 | **1** | economy |
| employment, energy, tax, justice, social, education, ... | 0 | 0 | ? | 0 | 0 | |

"?" = not known this run (US top 5 incomplete).

### Draft lead domains

| Bucket | Lead domains | Evidence in one line each |
| --- | --- | --- |
| **Politics (5)** | immigration | top 2 in France (YouGov) and the UK (Ipsos, joint first) |
| | foreign_affairs | UK "defence and foreign affairs" 18%; Canada "Trump and his administration" 38% |
| | defence | UK "defence and foreign affairs" 18%; newsrooms: no own section (tie-break weak) |
| | security | France crime 38% joint first (Ipsos June); 12% in YouGov |
| | institutions | US: government / politics top item (Gallup) |
| **Economy (3)** | economy | top 3 in all four countries (inflation, cost of living) |
| | housing | Canada 33% (Abacus); top issue in Spain (not covered) |
| | employment **or** energy | both 0 points; newsroom tie-break not verified today → **your choice** |
| **Other (2)** | health | France 25%, UK (NHS) 17% |
| | environment | France 19%; newsrooms: Planète, Environnement, Climate sections (memory) |

Not chosen this run: justice (politics, 0), tax, agriculture (economy, 0), education, social, transport, digital,
culture (other, 0).

## 5. Time horizon (the founder's second ratio, for information)

The founder also wants claims due in more than 5 years : about 2 years : 1 year or less = 5 : 3 : 2. This method
does not set horizons, but the lead domains affect it: long-horizon checkable claims gather in **environment**
(2030 and 2050 climate targets, SDGs), **defence** (spending targets to 2030 to 2035), **energy** (energy-mix
targets), **social** (pension reforms) and **economy** (debt and deficit paths). Economy-bucket claims are mostly
1 to 2 years. Step 2 (choosing issues) should count horizons per lead domain.

## 6. Objections and risks (principle 6)

1. **Polls differ by country.** Immigration leads in the UK, cost of living in Canada, government in the US. A
   points-per-country score treats the four countries as equal; France is our home market but counts for one.
   Alternative: weight France double. I did not, to keep one ruler (principle 3); the founder may decide otherwise.
2. **US evidence is thin this run.** Gallup's monthly tables did not render and no figure after July 2026 was found.
   The US column is mostly "?"; this can change the politics list (immigration likely gains a point).
3. **Many numbers are from search summaries,** not the original pages (marked). This is a demo; the real run must
   read the pages. Newsroom sections are from memory.
4. **Politics vs economy overlap.** "Cost of living" is the top worry everywhere and sits in economy; but most claims
   about it come from politicians in campaigns. The bucket is decided by the **subject** of the claim, not by who
   says it. Without that rule the 5:3:2 split cannot be counted.
5. **The 5:3:2 ratio vs what is checkable.** Plain, dated, checkable claims are easiest in economy (prices, jobs,
   budgets) and hardest in politics (institutions, foreign affairs: "we will restore trust"). Holding politics at 50%
   could push us toward vaguer claims, or a slower politics pipeline. Suggestion: treat 5:3:2 as a target measured
   monthly on published claims, and report the gap rather than lower the bar of the gates.
6. **Polls measure worry, not importance.** People rank what hurts now (prices); slow, large issues (pensions, debt,
   climate) score low but matter for long-horizon claims. That is why the time-horizon ratio (section 5) should be
   checked separately.
7. **"Lead domains" could look like an editorial line.** Publishing the run file (polls, waves, ranks) with each
   change keeps it a rule, not a choice (principles 2 and 3).
8. **Copying polling firms' categories** ties us to their wording; Ipsos may change its list. The item → code table
   absorbs that: add a row, do not change codes.
