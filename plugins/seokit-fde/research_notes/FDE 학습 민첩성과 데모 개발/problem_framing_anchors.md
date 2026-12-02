# Problem Framing Anchors: lightweight artifacts that fix a shared customer-problem definition early

Research date: 2026-12-02. Scope: short artifacts that pin down the customer problem, act as a north star during fast iteration, and get revised on purpose. The context is FDE-style demo building (1–5 days, built from interview transcripts and diagnostic documents, with little domain knowledge).

**Method note / source-quality caveat:** This session's network policy blocked direct page fetches of basecamp.com, producttalk.org and workingbackwards.com (DNS refused). Per the session rules I stopped fetch attempts and relied on web-search result summaries. Where a claim rests on a search-summary paraphrase of a primary page rather than a page I read, it is marked "(via search summary)". Claims marked "(background knowledge; not re-verified this session)" are well known but were not re-checked. Treat those as needing a spot-check before you quote them verbatim.

---

## Q1. Which anchor formats exist, what are their templates, and how long do they take?

### Takeaway
The formats fall into three tiers. (a) One-sentence problem anchors: POV, HMW, job story, SCQA. (b) One-page anchors: Shape Up pitch, A3, Lean Canvas, problem-framing canvas, PR/FAQ press release. (c) Living structures: Opportunity Solution Tree, Impact Map, tenets. For a 1–5 day demo, a one-sentence anchor plus a few "no-gos" and an assumption list gives most of the benefit. None of the primary sources I found gives a measured writing time, so the time estimates below are inferences.

### Cited Findings

**One-sentence formats**
- **d.school Point-of-View (POV):** It combines user + need + insight "as an actionable problem statement that will drive the rest of your design work." Stanford template: "[USER] needs to [USER'S NEED] because/but/surprisingly [INSIGHT]." The insight should be "a synthesised statement that you can leverage in your designing solution," not just the reason for the need. The POV should not dictate a solution. — [Stanford d.school POV reading](https://hci.stanford.edu/courses/cs247/2011/readings/dschool-pov.pdf); [Stanford CS147 'Define' lecture 2024](https://hci.stanford.edu/courses/cs147/2024/au/lectures/03-define.pdf); [IxDF on POV + HMW](https://ixdf.org/literature/article/define-and-frame-your-design-challenge-by-creating-your-point-of-view-and-ask-how-might-we) (via search summary)
- **How Might We (HMW):** It is written after the POV. One formula is "How might we [intended action] for [potential user] so that [desired outcome]." POV and HMW are separate method cards in the HPI d.school Method Cards (2025). — [HPI d.school Method Cards Basic 2025](https://hpi.de/fileadmin/d_school/resources/publication-whitepaper/books/Method-Cards_Basic_2025_Hyperlinks_EN.pdf); [IxDF](https://ixdf.org/literature/article/define-and-frame-your-design-challenge-by-creating-your-point-of-view-and-ask-how-might-we) (via search summary)
- **Job story (JTBD):** "When ____ (situation), I want to ____ (motivation), so I can ____ (expected outcome)." Intercom developed the format, and Alan Klement later named it "Job Stories." Klement extended it to products with multiple roles. — [Intercom, "How we accidentally invented Job Stories"](https://www.intercom.com/blog/accidentally-invented-job-stories/) (via search summary)
- **Minto SCQA:** Situation (accepted background the reader already knows) → Complication (what changed or is going wrong) → Question (ideally a single, simple question) → Answer (the governing thought, with supporting arguments in a pyramid under it). Barbara Minto developed it at McKinsey as the introduction structure for the Pyramid Principle. — [Monash University, Minto approach guide](https://www.monash.edu/student-academic-success/excel-at-writing/how-to-write/business-paper-using-the-minto-approach); [Management Consulted, SCQA](https://managementconsulted.com/scqa-framework/) (secondary; via search summary)

**Diagnostic / factual specification formats**
- **Kepner-Tregoe problem specification (IS / IS NOT):** It specifies What, Where, When and Extent. For each, it records what the problem IS and what it IS NOT, plus the *distinctions* between them ("the distinction column is the most important"). It fits troubleshooting when the cause is unknown. KT's own guide asks for an "accurate, factual, specific description of the symptoms … in What, Where, When, Extent – IS/IS NOT format." — [Kepner-Tregoe PA Application Guide, July 2024](https://kepner-tregoe.com/app/uploads/2024/07/PA-Application-Guide_22July2024.pdf); [Virginia Tech CS2104 KT notes](https://courses.cs.vt.edu/cs2104/Fall13/notes/KTNotes3.pdf) (via search summary)
- **Toyota / LEI A3 report:** A single-page "problem-solving story" laid out roughly along PDCA: Background → Current condition (facts, figures, often a diagram) → Target condition (measurable) → Root-cause analysis (e.g., 5 Whys) → Countermeasures → Implementation plan (who/what/when) → Effect confirmation → Follow-up. It names an owner. — [LEI excerpt from *Managing to Learn*](https://www.lean.org/Search/Documents/229.pdf); [LEI, "Using A3 problem solving to make the thinking process visible"](https://www.lean.org/the-lean-post/articles/using-a3-problem-solving-to-make-the-thinking-process-visible); [Montana State (Sobek) A3 report page](https://naturefilm.montana.edu/dsobek/a3/report.html) (via search summary)
- **Problem framing / problem statement canvases:** MITRE's Problem Framing Canvas walks through guiding questions and ends with a problem statement that becomes a "How might we…" question. Teams may skip questions that don't apply. Other canvases ask about root causes and impact, who is most affected and how many, current workarounds, and 4W/5W (who/what/where/when/why). — [MITRE Innovation Toolkit, Problem Framing](https://itk.mitre.org/toolkit-tools/problem-framing/); [MITRE canvas PDF](https://itk.mitre.org/wp-content/uploads/2021/01/Problem-Framing-Canvas-Color-Print.pdf); [Smartsheet 5W templates](https://www.smartsheet.com/content/problem-statement-templates) (via search summary)

**One-page product/strategy anchors**
- **Amazon Working Backwards PR/FAQ:** It is a mock press release written *before* building. The press release is a few paragraphs and always under one page. The FAQ should be five pages or less (not six). Bryar & Carr, *Working Backwards* (2021), describe it as the main tool of the process. — [About Amazon, "An insider look at Amazon's culture and processes"](https://www.aboutamazon.com/md/news/workplace/an-insider-look-at-amazons-culture-and-processes); [Commoncog, "Putting Amazon's PR/FAQ to practice"](https://commoncog.com/putting-amazons-pr-faq-to-practice) (via search summary). The usual press-release parts are headline, subheading, summary paragraph, problem paragraph, solution paragraph, internal quote, how to get started, customer quote, plus an external FAQ and an internal FAQ. (Background knowledge; not re-verified this session — [workingbackwards.com PR/FAQ page](https://workingbackwards.com/concepts/working-backwards-pr-faq-process/) was blocked.)
- **Shape Up pitch (Basecamp/37signals, Ryan Singer, 2019):** It has five ingredients: **Problem** (the raw idea or use case that motivates the work), **Appetite** (how much time we want to spend, which limits the solution), **Solution** (core elements, drawn as breadboards or fat-marker sketches), **Rabbit holes** (solution details worth calling out up front to avoid problems, often "just a few lines of text"), and **No-gos** (functionality or use cases "we intentionally aren't covering to fit the appetite or make the problem tractable"). A pitch is ready to bet on only when problem, appetite and solution come together. Stating the appetite up front "prevents unproductive conversations." — [Shape Up ch. 6 "Write the Pitch"](https://basecamp.com/shapeup/1.5-chapter-06) (via search summary; direct fetch blocked); [37signals podcast "Writing a Pitch"](https://37signals.com/podcast/writing-a-pitch/)
- **Lean Canvas (Ash Maurya, ~2010):** It is a one-page adaptation of Osterwalder's Business Model Canvas. Key Partners is replaced by **Problem** (top 1–3 problems, with existing alternatives). The suggested fill order is Problem → Customer segments → Unique value proposition → Solution, because "the Problem-Customer pair usually drives the rest of the canvas." — [LEANSTACK, "What is Lean Canvas"](https://leanspark.leanstack.com/learn/what-is-lean-canvas/); [Atlassian Lean Canvas guide](https://www.atlassian.com/software/confluence/resources/guides/how-to/lean-canvas) (via search summary). I could not confirm the often-repeated "fill it in under 20 minutes" claim in any source I found.

**Living / tree structures**
- **Opportunity Solution Tree (Teresa Torres, published 2016; central to *Continuous Discovery Habits*, 2021):** The root is the **desired outcome** ("the business need that reflects how your team can create value"). Under it are **opportunities** ("customer needs, pain points, and desires that, if addressed, will drive your outcome"; these are *not* solutions in disguise), then **solutions**, then **assumption tests** ("how you'll evaluate which solutions will best create customer value while driving business value"). Interviews are generative and assumption tests are evaluative. — [Product Talk, Opportunity Solution Trees](https://www.producttalk.org/opportunity-solution-trees/); [Product Talk glossary](https://www.producttalk.org/glossary-discovery-opportunity-solution-tree/) (via search summary)
- **Impact Mapping (Gojko Adzic, book 2012):** It is a mind map built from Why (goal) → Who (actors) → How (impacts, i.e. behaviour changes) → What (deliverables). Adzic says the goal should capture what makes something *successful*, not merely useful. Each level is an explicit assumption. — [gojko.net, Impact Mapping](https://gojko.net/books/impact-mapping); [Adzic on the impact-mapping mailing list](https://groups.google.com/g/impact-mapping/c/a-R7hbJClOU); [TechTarget explainer](https://techtarget.com/searchsoftwarequality/tip/How-to-apply-impact-mapping-to-software-with-examples) (via search summary)
- **Tenets (Amazon/AWS):** A tenet is "an organisational belief that speeds up decisions." It helps teams agree on what matters and, by extension, what doesn't. Tenet sets end with "unless you know better ones." — [AWS Enterprise Strategy blog, Phil Le-Brun, "Tenets: supercharging decision-making"](https://aws.amazon.com/blogs/enterprise-strategy/tenets-supercharging-decision-making); [amazon.jobs Principal Engineering tenets](https://www.amazon.jobs/content/en/teams/principal-engineering/tenets) (via search summary)

**Writing-time evidence**
- I found no primary source that gives a measured or recommended time to write a POV, HMW, job story, pitch, A3 or PR/FAQ. Practitioner accounts of PR/FAQ describe many rounds of review over weeks for major Amazon initiatives (background knowledge from Bryar & Carr; not re-verified). That is the opposite of what a demo context needs.

### Inferences
- Rough writing-time estimates (my inference, not sourced): one-liners (POV, HMW, job story, SCQA) take 5–20 min once you have the interview material. Problem framing canvas or KT IS/IS-NOT: 20–45 min. Shape Up-style mini-pitch: 30–90 min. One-page A3 or press-release-only PR/FAQ: 1–2 h. Full PR/FAQ with FAQ, OST or impact map: half a day or more, and they pay off over multi-week horizons.
- The formats differ in *what* they fix. POV/job story fix the user and their need. SCQA fixes the "why now / what changed." KT IS/IS-NOT fixes the symptom boundary, which suits "diagnostic document" inputs. The pitch fixes the *scope boundary* (appetite + no-gos). PR/FAQ fixes the customer-visible outcome. An FDE's "contradicting earlier decisions" problem is mostly a missing scope boundary and outcome, not only a missing problem sentence. So pair a one-liner with explicit no-gos.

### Gaps
- No timed studies of how long any of these formats takes to write.
- Shape Up and Product Talk wording came from search summaries because direct fetches were blocked. Verify quotes against [Shape Up ch. 6](https://basecamp.com/shapeup/1.5-chapter-06) and [Product Talk](https://www.producttalk.org/opportunity-solution-trees/) before quoting verbatim.
- I found no authoritative source called "problem statement canvas"; the term is used loosely across many vendor templates.

---

## Q2. How are anchors used as a decision filter downstream?

### Takeaway
Anchors work as filters when they state a real trade-off or an explicit exclusion. Examples are a tenet that says what you will give up, a no-go, a fixed appetite, or a target condition. Generic statements ("we optimise for value") don't filter anything. The common mechanism: when a detailed decision comes up, ask whether it serves the anchored outcome within the appetite, and whether it is on the no-go list.

### Cited Findings
- **Tenets as tie-breakers:** Le-Brun says vague statements don't work. "We optimise for value" doesn't guide decisions because nobody would optimise for useless features, so good tenets state a real trade-off. Clear tenets let leaders "step back from individual decisions and focus on the decision framework," which brings more trust, more speed and less conflict. — [AWS, "Tenets: supercharging decision-making"](https://aws.amazon.com/blogs/enterprise-strategy/tenets-supercharging-decision-making) (via search summary)
- Tenets "get everyone in agreement about critical questions that can't be verified factually," and tension between tenets is expected (e.g., agility vs. policy enforcement). — [AWS, Joe Chung, "Tenets Provide Essential Guidance on Your Cloud Journey"](https://aws.amazon.com/blogs/enterprise-strategy/tenets-provide-essential-guidance-on-your-cloud-journey) (via search summary)
- **Disagreement resolution:** I found no official Amazon procedure that uses tenets to settle disputes. The closest documented practice is the "Disagree and commit" leadership principle. — search result summary across [Fast Company](https://www.fastcompany.com/90334069/these-are-amazons-38-rules-for-success) and [Wikipedia "Disagree and commit"](https://www.wikipedia.org/wiki/Agree_and_commit); flagged as unconfirmed.
- **Shape Up no-gos and appetite cut scope:** No-gos are use cases "we intentionally aren't covering to fit the appetite or make the problem tractable." Rabbit holes are resolved in the pitch so the build team doesn't stall on them. The appetite is a fixed time budget ("fixed time, variable scope"), so scope shrinks to fit instead of the deadline moving. — [Shape Up ch. 6](https://basecamp.com/shapeup/1.5-chapter-06) (via search summary); "fixed time, variable scope" framing from the Shape Up book (background knowledge; not re-verified)
- **OST as a comparison filter:** Torres structures decisions as "compare and contrast" among sibling options under one parent. Opportunities get smaller further down the tree, so a team works on one opportunity at a time, and assumption-test results feed back up the tree to discard or generate ideas. — [Product Talk](https://www.producttalk.org/opportunity-solution-trees/) (via search summary)
- **Impact map as a filter:** Each deliverable must trace back through an impact (a behaviour change of a named actor) to the goal. A deliverable with no path to the goal is a candidate to cut. — [TechTarget impact-mapping explainer](https://techtarget.com/searchsoftwarequality/tip/How-to-apply-impact-mapping-to-software-with-examples); [gojko.net](https://gojko.net/books/impact-mapping) (via search summary)
- **A3 target condition as a filter:** Countermeasures must address the identified root cause and are checked against a measurable target condition, with 2–5 KPIs suggested for effect confirmation. — [LEI Managing to Learn excerpt](https://www.lean.org/Search/Documents/229.pdf); [Montana State A3 page](https://naturefilm.montana.edu/dsobek/a3/report.html) (via search summary)
- **SCQA "Answer" as a filter:** Everything below the governing Answer must support it (pyramid logic). Material that doesn't support the answer is out. — [Monash Minto guide](https://www.monash.edu/student-academic-success/excel-at-writing/how-to-write/business-paper-using-the-minto-approach) (via search summary)

### Inferences
- For an FDE demo, the anchor should be turned into a 3–5 item **decision checklist** that you consult on each non-trivial choice: (1) Does this make the moment in the demo script where the customer's problem is visibly solved more convincing? (2) Is it on the no-go list? (3) Does it fit the remaining appetite? (4) Does it contradict a stated tenet or principle? This is how Shape Up and tenets operate, scaled down.
- Write 2–4 demo-specific tenets as explicit trade-offs, e.g. "Real customer data shape over polish" or "One end-to-end path over breadth." By Le-Brun's test, these are the useful kind because they say what you are giving up.

### Gaps
- I found no empirical study measuring whether tenets or no-gos reduce decision reversals. The evidence is practitioner testimony only.
- No primary Amazon document describing tenet-based dispute resolution was retrievable.

---

## Q3. How do teams handle new information that changes the anchor?

### Takeaway
The healthy pattern is "commit, but with a written revision trigger." Sources give these mechanisms: tenets' "unless you know better ones" clause, OST assumption tests that feed results back up the tree, impact-map levels treated as assumptions, A3 check/follow-up loops, and Saffo's "strong opinions, weakly held" (with well-documented abuse). Nothing I found prescribes formal versioning for a problem statement. That has to be designed.

### Cited Findings
- **"Unless you know better ones":** AWS tenet sets end with this phrase, which invites debate as products change. Le-Brun frames the challenge as making tenets both durable and changeable. — [AWS tenets blog](https://aws.amazon.com/blogs/enterprise-strategy/tenets-supercharging-decision-making); [Bardoloi, "unless you know better ones" (2018)](https://bardoloi.github.io/blog/2018/12/05/unless-you-know-better-ones/) (via search summary)
- **OST feedback loop:** As teams collect data from assumption tests, they throw away some ideas and generate new ones, so the tree is a living artifact. — [Product Talk](https://www.producttalk.org/opportunity-solution-trees/) (via search summary)
- **Impact mapping rests on explicit assumptions.** Stating them clearly is presented as a benefit. — [Amplitude on impact maps](https://www.amplitude.com/en-us/blog/impact-map.md); [TechTarget](https://techtarget.com/searchsoftwarequality/tip/How-to-apply-impact-mapping-to-software-with-examples) (via search summary)
- **A3 PDCA:** Effect confirmation is checked against the target condition, and follow-up actions are a standard section. If the root cause was defined wrongly, "the problem will likely resurface," which prompts a revision of the A3. — [LEI Managing to Learn excerpt](https://www.lean.org/Search/Documents/229.pdf); [Pennsylvania HR, Lean A3 problem solving text](https://www.pa.gov/content/dam/copapwp-pagov/en/hrmoa/documents/training-development/documents/text-leana3problemsolving.htm) (via search summary)
- **Strong opinions, weakly held (Paul Saffo):** He has used it as a forecasting mantra since the mid-1980s: "Allow your intuition to guide you to a conclusion, no matter how imperfect; then prove yourself wrong. Engage in creative doubt." The point is to identify "the full range of possible outcomes," not illusory certainty (Saffo blog, July 2008). — [EDUCAUSE Saffo interview (1998)](https://library.educause.edu/resources/1998/1/paul-saffo-interview-betting-on-strong-opinions-weakly-held); [Long Now, "Six rules for effective forecasting"](https://longnow.org/ideas/six-rules-for-effective-forecasting/) (via search summary)
- **Critique:** People often use the phrase to justify the "strong" half without honouring the "weakly held" half. Commoncog argues it can become a way to defend bad opinions while avoiding accountability, and suggests stating beliefs with explicit probabilities instead. — [Commoncog, "Strong opinions weakly held is bad"](https://commoncog.com/strong-opinions-weakly-held-is-bad/); [Pascal Finette / The Heretic](https://medium.com/the-heretic/strong-opinions-weakly-held-aca6b48d78e9) (via search summary)
- **Kepner-Tregoe:** The IS/IS-NOT specification has to be updated with new facts. KT's guide requires the specification to stay factual and specific, so new symptom data changes the boundary. — [KT PA Application Guide 2024](https://kepner-tregoe.com/app/uploads/2024/07/PA-Application-Guide_22July2024.pdf) (via search summary)

### Inferences
- Practical design for an FDE (inference): keep the anchor as a short versioned block at the top of the working doc, e.g. `Problem v1 (Day 1 10:00): …`, with an "Assumptions this rests on" list of 3–5 items, each with a confidence level (taking Commoncog's critique on board) and a "what would change my mind" trigger. When new interview or diagnostic info arrives, check it against the assumptions list first. Bump the version only when an assumption flips, and write one line on *why* (a decision log). This makes changes deliberate rather than drift, which directly targets the "later decisions contradicted earlier ones" pain.
- Contradictory decisions often come from silent anchor drift. Explicit versioning turns drift into a visible event you can reconcile: re-check earlier decisions that depended on the flipped assumption.

### Gaps
- I found no published practice or study on versioning problem statements specifically. Practitioner "assumption log / hypothesis register" templates exist widely (e.g., in Lean UX), but I did not retrieve a primary source in this session.

---

## Q4. Evidence that early, clear problem definition reduces rework and decision churn

### Takeaway
The direction of the evidence is consistent: requirements and communication problems are top-ranked causes of failure, and goal clarity improves performance. But the famous quantitative claims are weaker than often presented. The "100x cost to fix later" figure has questionable provenance and is much smaller for small systems. Goal-setting effects are robust for individuals but come mostly from the theory's authors and show large variance. No study directly tests "one-line problem anchor → fewer contradictory decisions in short demo builds."

### Cited Findings
- **Boehm & Basili, "Software Defect Reduction Top 10 List" (IEEE Computer, Jan 2001):** It is based on "a concise selection of empirical data," roughly in priority order. Item 1: finding and fixing a problem after delivery is "often 100 times more expensive" than during requirements/design, but the ratio is about 5:1 for small, non-critical systems. Item 2: projects spend about 40–50% of effort on avoidable rework. About 80% of avoidable rework comes from 20% of defects. — [Boehm & Basili 2001, UMD PDF](https://www.cs.umd.edu/~basili/publications/journals/J81.pdf) (the 80/20 and empirical-basis statements via search summary; the 100x / 5:1 and 40–50% figures are background knowledge of this paper, not re-verified against the PDF this session)
- **Provenance critique:** Laurent Bossavit (*The Leprechauns of Software Engineering*) traced the cost-of-defect curve citations to secondary sources such as Pressman's textbook and IBM course notes, not published primary studies, and concluded the evidence "just isn't up to any reasonable standard." — reported in [DianApps blog](https://dianapps.com/blog/mobile-app-prototyping-tools/) (weak secondary source; check against Bossavit's own book on Leanpub before relying on it)
- **NaPiRE (Naming the Pain in Requirements Engineering), Méndez Fernández et al.:** It surveyed 228 companies in 10 countries (2014/15 round) on 21 RE problems. "Incomplete requirements dominate the list of top 10 problems in RE directly followed by communication flaws between the project team and the customer." Causes of communication flaws are mostly organisational (language barriers, missing customer engagement, no direct customer contact). Effects include poorer quality from incorrect or missing features. — [arXiv 1611.10288 (Empirical Software Engineering)](https://arxiv.org/abs/1611.10288); [IEEE Software 2018 summary](https://computer.org/csdl/mags/so/2018/01/mso2018010112-abs.html); [Austria/Brazil replication on incomplete/hidden requirements](https://arxiv.org/pdf/1612.00163) (via search summary). This is a large, replicated practitioner survey, but perception-based, not a controlled experiment.
- **Goal-setting theory (Locke & Latham):** Specific, difficult goals consistently beat "do your best." Meta-analytic effect sizes were reported at about d = .42–.80 (2002 review of 1990 meta-analyses). — [Locke & Latham 2002, American Psychologist (PDF)](https://goal-lab.psych.umn.edu/orgpsych/2020/readings/5.%20Motivation/Locke%20&%20Latham%20(2002).pdf)
- **Independent check:** Tubbs (1986) meta-analysis found "strong support" but "a large amount of variation," especially in experimental studies. — [Tubbs meta-analysis record, Univ. of Houston](https://uh-ir.tdl.org/handle/10657/13498). A 2020 systematic review of goal setting in behaviour change found a small positive unique effect. — [2020 goal-setting meta-analysis PDF](https://eclass.uth.gr/modules/document/file.php/PE_P_160/2022%20goal%20setting%2C%20imagery%2C%20attention%20Yannis%20Theodorakis/2020%20Goalsetting%20on%20behavior%20change%20meta.pdf) (via search summary)

### Inferences
- Honest framing for the report: early problem definition is *supported in direction* by practitioner surveys (NaPiRE) and goal-setting research. The specific multipliers people quote (10x/100x) should not be cited as established fact. For a 1–5 day demo (a "small, non-critical system"), even Boehm & Basili's own number points to modest multipliers. The stronger argument for an anchor in this context is *decision speed and consistency*, not the cost-of-defect curve.
- Goal-setting research concerns motivation and performance on tasks with clear goals. Its transfer to "a problem sentence improves design-decision consistency" is plausible but indirect.

### Gaps
- No controlled study found on "problem statement written first → fewer decision reversals / less rework" in software or design work.
- No team-level goal-clarity meta-analysis was retrieved. Locke & Latham's figures come largely from the theory's authors.
- I did not read Bossavit's primary text in this session.

---

## Q5. Which formats best fit a 1–5 day demo build, and what can AI draft vs. what must come from the human?

### Takeaway
Best fit: a **"demo pitch" one-pager**. It is a hybrid of a POV/job-story problem line, an SCQA framing, Shape Up appetite + no-gos + rabbit holes, a 3–5 item assumption list, and a press-release-style "demo moment" (the customer-visible outcome, written first). Heavier artifacts (full PR/FAQ, OST, impact map, full A3) fit better over longer horizons. AI can draft most of the descriptive content from transcripts, with source tracing. The human must own the insight/priority choice, the appetite, the no-gos and the final commitment.

### Cited Findings
- **Evidence on AI drafting from interview transcripts:** A GPT-4o goal-extraction pipeline recovered about 62% of the goals humans extracted from 15 interview transcripts across 29 domains. Its trace-to-source accuracy was about 98.7%, and goal-refinement links were about 72% accurate per human annotators. — [Generative Goal Modeling, arXiv 2509.01048 (2025)](https://arxiv.org/html/2509.01048v1); [Sharfuddin et al., RE'25, CMU](https://www.cs.cmu.edu/~breaux/publications/sharfuddin-re25.pdf) (via search summary)
- A WER 2025 benchmark of LLM requirement extraction from interview transcripts recommends hybrid AI–human workflows and domain-specific tuning, which suggests raw extraction isn't reliable alone. — [WER 2025 paper](https://werpapers.dimap.ufrn.br/papers/WER2025/wer202511.pdf) (via search summary)
- An industry preliminary study separates explicit requirements from *latent* requirements judged by domain experts. I saw only its design, not its results. — [arXiv 2606.25867](https://arxiv.org/pdf/2606.25867)
- Caveat: much of this work uses student or simulated interviews. — [LLMREI, arXiv 2507.02564](https://arxiv.org/html/2507.02564v1) (via search summary)
- The POV "insight" is meant to be a *synthesised* takeaway, not a restatement. — [d.school POV](https://hci.stanford.edu/courses/cs247/2011/readings/dschool-pov.pdf). Adzic's goal must express *success*, not usefulness. — [Adzic mailing-list post](https://groups.google.com/g/impact-mapping/c/a-R7hbJClOU). Appetite is a business decision about how much time the problem is *worth*. — [Shape Up ch. 6](https://basecamp.com/shapeup/1.5-chapter-06). These are the judgement-heavy fields.

### Inferences
**Fit ranking for a 1–5 day demo (inference from the format properties above):**

| Format | Fit for 1–5 day demo | Why |
|---|---|---|
| POV / job story one-liner | High | It takes minutes, and an FDE can hold it in their head. It gives the user + need + insight lens for every UI and data decision. |
| SCQA | High | It fits diagnostic documents ("situation → what broke → question"). The Answer becomes the demo thesis. |
| Shape Up appetite + no-gos + rabbit holes | High | It directly fixes the scope-drift and contradiction pain. Appetite = demo deadline. |
| PR "headline + problem + solution + customer quote" only (skip long FAQ) | Medium–High | Writing the demo's "wow moment" first is working backwards scaled down. The full FAQ is too heavy. |
| KT IS / IS-NOT | Medium | It is good when the input is a diagnostic or incident doc and the boundary of the problem is unclear. |
| Lean Canvas | Low–Medium | It is business-model oriented. Its Problem and Customer boxes are useful, the rest mostly isn't for a demo. |
| A3 | Medium (for operational/process problems) | It fits if the customer's problem is a process gap with measurable current vs. target. Otherwise it is too much. |
| OST / Impact Map | Low for a single demo | They pay off across multiple iterations and options. They can be used as a 10-minute sketch to choose *which* opportunity the demo addresses. |
| Full PR/FAQ, full A3 | Low | They take multiple review rounds. They are designed for funding decisions, not a 3-day demo. |

**Suggested "Demo Anchor" template (≈30–60 min; synthesised from the sources above):**
1. Problem (POV): `[User role] needs to [need] because [insight]`
2. Job story: `When [situation], I want to [motivation], so I can [outcome]`
3. SCQA one-liner: Situation / Complication / Question / Answer (= the demo's thesis)
4. Demo moment (working backwards): one paragraph describing what the customer sees in the demo that proves the problem is solved, plus one imagined customer quote
5. Appetite: deadline and effort budget
6. No-gos (3–5) and rabbit holes (2–3)
7. Tenets / tie-breakers (2–3 explicit trade-offs)
8. Assumptions (3–5), each with a confidence level and a "what would change my mind" trigger, plus Version + change log

**AI vs. human split (inference, supported by the extraction evidence above):**
- *AI can draft (with citations back to transcript lines):* Situation and Complication facts; candidate user roles and needs; candidate job stories; KT IS/IS-NOT tables from diagnostic docs; a list of candidate opportunities and pain points; a draft assumptions list; candidate rabbit holes (technical unknowns); a glossary of domain terms for a low-domain-knowledge builder. The ~98.7% source-tracing result suggests demanding a quote or line reference for every AI-drafted claim, which makes human review fast.
- *Human must decide:* which insight and opportunity to bet on (prioritisation), the appetite, the no-gos, the tenets/trade-offs, the demo moment that will land with *this* customer, and when to revise the anchor version. The 62% recall figure means AI will miss roughly a third of what humans would extract, so a human pass over the transcript for "what did the AI miss or over-weight" is still needed.

### Gaps
- No study evaluates AI-drafted POV, PR/FAQ or pitch documents specifically, or measures their downstream effect on decision consistency.
- No published case studies of FDE / solutions-engineering teams using a specific anchor format for short demo builds. Practitioner material on Palantir-style FDE demo workflows was outside what I could retrieve.
