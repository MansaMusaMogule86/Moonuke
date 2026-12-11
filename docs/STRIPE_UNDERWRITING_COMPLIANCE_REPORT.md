# Stripe underwriting compliance pass: report

**Date:** 2026-12-11. **Checked against:** commit `c73f793` (branch `feat/stripe-connect-sample`, the deployed code).
**Nature:** a report only. No site copy, page, setting, Stripe account or deployment was changed.
**Not legal advice.** Items that need a lawyer are marked **[LEGAL REVIEW]**.

---

## Owner decision, 2026-12-11 (added after the first version of this report)

Asked "Is adult content (nudity, sexual content) really banned on DivaFans as a business decision?", the owner answered: **"Yes, banned."** This is recorded as decision **A32** in `docs/DECISIONS.md`. So **Option A applies**, and the parts of this report that only waited on that answer are now drafted.

**The decision is made; the enforcement is not built yet.** Until it is, "we prohibit adult content **and enforce it**" is still not a true sentence, and nothing should be sent to Stripe. In order:

1. **Say where the line is (Q2)** and give the true creator list (Q3). One paragraph from the owner is enough.
2. **Check today's creators (Q4).** Anyone invited, approved or live whose content or linked socials are adult has to be dealt with before the policy is published.
3. **Build the enforcement (§3c: P1, P2, P8).** Every post reviewed before it is visible, a "not allowed: adult content" rejection reason, the same rule in application review, message media kept off.
4. **Publish the legal pages (P4)** after a lawyer has read them, with the company name and contact email (Q5, Q6), and link them from the footer and sign-up.
5. **Apply the copy changes (§3, §4)** in English, French and Arabic.
6. **Correct the older documents** that say "adult" (§3c, P7).
7. **Then** fill in §6 and apply to Stripe.

Steps 3, 5 and 6 are code and copy work that can be done on request. Each needs the owner's go-ahead, and deployment needs it separately.

## 0. Bottom line (as first written, before the decision)

The prompt template says: *"we are NOT an adult platform; adult content is prohibited and we enforce that."*

**The repository does not support that statement.** The project's own documents describe DivaFans as a platform that expects adult content, and they say in writing that Stripe is therefore excluded. Nothing in the product or its documents bans adult content.

So this report does **not** contain a "we prohibit adult content" Content Policy or Stripe application text. Writing those now would describe the business to Stripe as something the documents say it is not. That is material misrepresentation: it gets accounts closed and funds held, and it can be treated as fraud.

What happens next depends on one business decision that only the owner can make (question Q1 below):

- **Option A: adult content really is banned, as a business decision.** Then the policy pages and the Stripe text can be written, the product needs a few real changes to enforce the ban (§3), and the project documents must be corrected. The copy in §4 and the partial drafts in §5 are written for this option.
- **Option B: adult content is allowed (what the documents say today).** Then Stripe is not the right processor, however the site is worded. The documents already name the processors that accept this category (CCBill, Segpay, Verotel, Epoch). Rewording the site to get past Stripe's review would be disguising the business, and I won't draft that.

---

## 1. Facts check: what the repository says

### 1a. Is adult content prohibited? No. The documents assume it is allowed.

| Source | What it says |
|---|---|
| `docs/DECISION_REGISTER.md:66` | "Payment processor (**adult-approved**): CCBill, Segpay, Verotel, Epoch. **Stripe is excluded**: adult content is on its prohibited list (VERIFIED, Stripe FAQ)" |
| `docs/DECISION_REGISTER.md:114` | "Stripe prohibits adult content (VERIFIED)." |
| `docs/launch-recovery/LAUNCH_ISSUES_STATUS.md:22,77-79` | Launch issue #8 is titled "**Adult-compatible payment processing**". Note: "Do NOT assume Stripe will approve **adult creator monetization**" |
| `docs/launch-recovery/LAUNCH_GO_NO_GO.md:25,43` | "Adult-Compatible Payments: NO-GO… Underwrite and approve an adult-compatible payment processor" |
| `docs/phase-8-infrastructure.md:49` | "No provider is assumed to accept **adult creator content**." |
| `docs/DECISION_REGISTER.md:70-72, 211` | Storage, database and email providers must confirm in writing "that adult content is permitted" |
| `docs/DECISION_REGISTER.md:139-151` | Age-verification laws for sites that allow pornography (UK, EU, US states) are analysed as applying to DivaFans |
| `docs/DECISION_REGISTER.md:149, 251` | Mastercard's adult-content rules are used as the design basis for participant consent records and pre-publication review |
| `docs/PROJECT_CONTEXT.md:4` | "competes with Fanfix, **OnlyFans, Fansly and Fanvue**" |
| `docs/deployment.md:72` | "legal/compliance review for an **18+ creator platform**" |
| `docs/MASTER_PRD.md`, `docs/DECISIONS.md` | Silent. No decision (A1–A31, or any default) bans adult, nude or sexual content |
| Product code (`src/**`) | No rule, text or check that prohibits nudity or sexual content. The automatic filters cover minors, non-consent, threats, scams and off-platform contact only (`src/lib/i18n.ts:271-273`) |

**In the other direction** (things that look non-adult): the homepage categories are Fashion, Fitness, Music, Beauty, Gaming, Lifestyle, Art (`src/components/home/Discover.tsx:8-14`); the dev seed creators are the same kind (`src/server/seed/data.ts:7-15`); the public homepage shows no age-restricted media (`docs/phase-2-architecture.md:162`, "curated SFW showcase"). These show how the site is *presented*. They are not a rule about what creators may post behind the paywall.

**"Fanfix as the benchmark":** Fanfix appears once, in a list of four competitors next to OnlyFans, Fansly and Fanvue. Nothing in the repository says DivaFans follows Fanfix's content rules.

### 1b. What moderation actually exists

Described from the code and documents. **Whether each item is switched on in production was not checked.**

| Control | Status | Source |
|---|---|---|
| Creators can only join by invitation, after the owner approves the application | Built | `docs/DECISIONS.md` A26, A30 |
| A person reviews every application; identity is checked by the team before a profile is published | Built, manual, no ID vendor | `docs/MASTER_PRD.md` §4; `docs/DECISIONS.md` V2 |
| Every post that carries an uploaded file waits for the owner's approval before anyone else can see it (enforced in the database) | Built | `docs/DECISIONS.md` A29 |
| Member reports on posts, creators, messages and comments, with reasons including "someone may be under 18" and "shared without consent" | Built | `src/lib/i18n.ts:299-306` |
| Urgent reports hide the post at once, pending review | Built | `docs/DECISIONS.md` S1 |
| Public takedown form, no account needed, 48-hour target, re-upload of a removed file blocked by fingerprint | Built | `src/app/takedown/page.tsx`; A29 |
| Message filter: refuses references to minors or non-consent, threats, scams, links and off-platform contact; repeated refusals pause messaging | Built | `docs/DECISIONS.md` MSG3 |
| Separate child-safety queue with 365-day legal holds | Built locally; NCMEC registration and counsel sign-off open | `docs/DECISION_REGISTER.md` L-5 |
| Participant (co-performer) age and consent records | Built; document verification needs a vendor | `docs/DECISION_REGISTER.md` L-3 |
| Statements of reasons and appeals for creators | Built; counsel review open | `docs/phase-9-notices-appeals.md` |
| Automated scanning (CSAM hash matching, nudity detection) | **Not built.** No scanner is integrated | A29; `docs/DECISION_REGISTER.md` P-4 |
| A rule or check that rejects adult content | **Does not exist** | — |
| Published Terms, Privacy Policy, Content Policy, Community Guidelines, Creator Terms | **Do not exist** as pages (see §2, Q6) | no such route under `src/app/**` |
| Fan age verification | 18+ tick box only. Verified age assurance is built but switched off | `docs/DECISIONS.md` D5; `docs/phase-10-age-geo.md` |
| Moderator staff role | Built, switched off. Today the owners do all review | `docs/phase-11-moderators.md` |

### 1c. Payments today

No payment provider is approved or active (`docs/PROJECT_CONTEXT.md:19`). The Stripe Connect code on this branch is a dev-only sample, off in production. `legalEntityName`, `tradingName` and `stripeAccountId` are empty (`docs/PAYMENTS_AND_WITHDRAWALS_STATUS.md:11`).

---

## 2. Open questions for the owner

Nothing below can be answered from the repository. Please don't let anyone guess these in a Stripe application.

| # | Question | Why it matters |
|---|---|---|
| ~~Q1~~ | ~~Is adult content banned as a real business decision?~~ **Answered 2026-12-11: "Yes, banned"** (A32). Assumed to cover posts, messages, profile images and paid messages; say so if any of those is meant to be an exception | — |
| Q2 | If yes to Q1: where exactly is the line? For example swimwear, lingerie, implied nudity, artistic nudity, fitness and "boudoir" photography | A Content Policy has to say where the line is, and the reviewers have to apply it |
| Q3 | What is the true, complete list of creator types you will accept? Are the seven homepage categories the real list? | Stripe asks what is sold. The answer must match the creators actually on the site |
| Q4 | Do any creators who are invited, approved or live today post adult content here or on their linked socials (for example an OnlyFans link)? | A reviewer follows creators' links. One adult creator contradicts a "no adult content" statement |
| Q5 | Legal entity name, where it is registered, registered address and company number | Required by Stripe and for the Terms. The repository has none (the docs mention a "US LLC" only as a plan) |
| Q6 | Who answers policy and legal email, and at which address (for example a support@ and a legal@ mailbox)? | The site shows no contact address at all today |
| Q7 | Who reviews content day to day, and how many hours a day is the queue watched? | The moderation paragraph must describe real people and real response times |
| Q8 | Which countries will you serve, and which will you block? | Open since `DECISIONS.md` open question 5. Stripe asks |
| Q9 | Refund and cancellation policy for fans | Stripe expects it on the site. Today: cancel at period end, no refunds (default F1), not published anywhere |
| Q10 | Platform fee and payout schedule | Open (`DECISION_REGISTER.md` B-1, B-8). The Creator Terms need it |
| Q11 | Has a lawyer been engaged for the Terms and Privacy Policy? | I can draft plain-language text; I can't give legal advice |

---

## 3. Red-flag audit

**How to read this table.** "Risk" means: how strongly this wording makes a payments reviewer think "adult platform". The replacement column applies **only under Option A** (a real ban). If adult content is allowed, do not apply these changes to get through Stripe review; that would be disguising the business.

Risk levels: **High** = likely to trigger a decline or questions on its own; **Medium** = adds to the impression; **Low** = fine alone, noticed in combination.

### 3a. Public pages (what a reviewer sees without an account)

| Location | Current copy | Why it's a risk | Risk | Replacement (Option A only) |
|---|---|---|---|---|
| `src/config/brand.ts:12` (tagline; also in every email footer) | "Exclusive content, memberships and conversations with creators" | "Exclusive content" is the stock phrase of adult subscription sites | Medium | "Memberships, posts and conversations with the creators you follow" |
| `src/config/brand.ts:14` (search and social preview text) | "Exclusive content. Real connections. A private world for creators and their fans." | "Exclusive" + "private world" together. This is the text Google and link previews show | High | "Memberships for fashion, fitness, music, beauty and lifestyle creators and their fans." (use the real list from Q3) |
| `src/components/home/Hero.tsx:90,112` | Headline "Exclusive Creators" | Says nothing about what creators make | Medium | Headline that names the content, e.g. "Creators worth following" |
| `src/components/home/Hero.tsx:117` | "Share exclusive content, grow your fanbase, and build a closer connection with your community…" | "Exclusive content" + "closer connection", no content type named | Medium | See §4 |
| `src/components/home/Hero.tsx:16` | Trust badge "Private by design" | "Private" next to paid content suggests secrecy about what is viewed | Medium | "Your details stay yours" |
| `src/components/home/Memberships.tsx:36` | "Choose how **close** you want to be." | Sells closeness to a person, not content. The single most suggestive line on the homepage | High | "Choose your membership." |
| `src/components/home/Memberships.tsx:19,22` | "VIP" · "VIP-only posts" · "Priority access in the creator's VIP room" | "VIP room" has a strip-club ring. "VIP" alone is common and low risk | High ("VIP room") / Low ("VIP") | "Premium" · "Premium-only posts" · "Priority replies from the creator" (only if that is true; otherwise drop the line) |
| `src/components/home/Memberships.tsx:37`; `ForCreators.tsx:6`; `Faq.tsx:12` | "Some posts can also be unlocked one at a time" · "a single paid unlock" | Pay-per-unlock is the signature mechanic of adult platforms | Medium | "Some posts are sold individually" · "a one-off purchase". **Copy alone doesn't fix this**: see §3c |
| `src/components/home/Privacy.tsx:7` | "Locked means locked" | Fine in substance (it is a security promise) | Low | "Members-only stays members-only" |
| `src/components/home/Privacy.tsx:8` | "Private conversations. Messages are between you and the creator." | Paid private messaging with a creator is a known adult pattern | Medium | "Direct messages. Messages are between you and the creator, and can be reported. Staff access is limited to logged safety reviews." |
| `src/components/home/Closing.tsx:16` | Eyebrow "Private Invitations" | "Private" again. Also out of date: fans now sign up openly (A30) | Medium | "Join free" |
| `src/components/home/Closing.tsx:22` | "Already invited? Your creators are waiting." | "Are waiting" for you is suggestive; also out of date (A30) | Medium | "Find the creators you follow." |
| `src/components/home/Faq.tsx:15` | "In some places the law requires an age check by an approved provider before **certain content** can be shown." | Tells the reader the site carries age-restricted content. Laws like this apply to pornography | **High** | Under Option A the sentence is untrue and should go: "Accounts are for people aged 18 and over." |
| `src/components/layout/SiteFooter.tsx:53` | "Accounts are for people aged 18 and over." | Already worded as account eligibility. Good | Low | Keep |
| `src/components/layout/SiteFooter.tsx` / `src/config/navigation.ts:39-57` | Footer has no Terms, Privacy, Content Policy, Contact or company details | Missing legal pages are an automatic underwriting failure, whatever the content | **High** | Add the links once the pages exist (§5) |
| `src/config/navigation.ts:54`; `src/app/takedown/page.tsx:19`; `TakedownForm.tsx:10` | "Report content" → "…if intimate images of you were shared without your consent… or to report child sexual abuse material" | A takedown route is a good thing and should stay. But this is the only policy-like page on the site, and it only talks about intimate images and CSAM | Medium | Keep the page. Under Option A, widen the opening so it reads as a general report form: "Use this form to report content that shouldn't be on DivaFans: images of you shared without consent, impersonation, copyright, or anything illegal." **[LEGAL REVIEW]**: the NCII wording was written to fit the TAKE IT DOWN Act |
| `src/config/navigation.ts:15` | Nav label "Creator Access" | Mild; "access" language | Low | "For Creators" |
| `src/app/verify-age/page.tsx:23` | "…a reliable age check before you can see age-restricted content" | Explicitly says age-restricted content exists. Page is switched off (`age_assurance` flag) | High if ever switched on | Under Option A the feature has no purpose; keep it off |

### 3b. Signed-in pages and sign-up (a reviewer who creates a free fan account sees these)

| Location | Current copy | Why it's a risk | Risk | Replacement (Option A only) |
|---|---|---|---|---|
| `src/lib/i18n.ts:409` | "Discover **exclusive creators**, connect with your favorites and **unlock premium experiences**." | "Unlock premium experiences" with a person is escort-style wording | **High** | "Follow creators, join their memberships and see their members-only posts." |
| `src/lib/i18n.ts:413` | "Build your community, share **exclusive content** and monetize your audience." | Stock adult-platform recruitment line | Medium | "Build your community and earn from memberships to your work." |
| `src/lib/i18n.ts:405` | Sign-up title "Your World. Your Rules." (also `brand.ts:11`) | "Your rules" reads as "no content rules" | Medium | Keep the brand line if you like it, but it must sit next to a visible Content Policy link |
| `src/lib/i18n.ts:429,453`; `src/app/invite/[token]/ActivateForm.tsx:23` | "I accept the Terms, Privacy Policy, and community rules." · "…Creator Terms, Privacy Policy, and content guidelines." | **These documents don't exist and the words aren't links.** People are ticking a box to accept nothing. A reviewer will click and find nothing | **High** (and a legal problem in its own right) **[LEGAL REVIEW]** | Same wording, each name linked to its page |
| `src/lib/i18n.ts:428` | "I confirm I am 18 or older." | Fine: eligibility wording | Low | Keep. See §5d for the helper line |
| `src/lib/i18n.ts:448-449` | "18 and over. DivaFans is for adults. Creators and fans must be 18 or older." | "For adults" is one step from "adult site" | Medium | "18 and over. You must be 18 or older to hold an account." |
| `src/lib/i18n.ts:326` | "…subscribe to **unlock private rooms**." | "Private rooms" is cam-site vocabulary | **High** | "…or subscribe for members-only posts." |
| `src/lib/i18n.ts:251,252,256,262` | "VIP Subscription Post" · "VIP Members Only" · "VIP-exclusive updates" | "VIP" is tolerable; consistent with the homepage choice | Low | Follow whatever replaces "VIP" on the homepage |
| `src/lib/i18n.ts:253-255,261` | "Paid Post" · "Unlock for {price}" · "One-time unlock ({price})…" | Pay-per-unlock over hidden media | Medium | "Buy this post for {price}" · "One-off purchase ({price}); stays in your Library." See §3c |
| `src/lib/i18n.ts:119,351` | "…unlocked messages…" · "**Exclusive paid messages** you unlock in conversations…" | Paid locked messages in private chat is the highest-risk adult mechanic (feature is not live) | High if launched | See §3c |
| `src/lib/i18n.ts:365` | "Private one-to-one conversations with creators." | As Privacy.tsx:8 | Medium | "One-to-one messages with creators." |
| `src/lib/i18n.ts:406` | "DivaFans is invitation-only. Fans join through a creator's personal invitation link…" | Not an adult signal, but **out of date** since A30 (fans sign up openly). I did not check whether this string is still displayed | Low | Correct or delete it |
| `src/server/email/templates.ts:36` | Footer: brand tagline + "Accounts are for people aged 18 and over." | Inherits the tagline issue | Low | Fixed by changing `brand.ts:12` |
| French and Arabic versions of all the above (`src/lib/i18n.ts:477-1083`) | Same meanings, e.g. FR "débloquez des expériences premium" (`:662`) | Same risks; reviewers do use translation | as above | Change together with the English |

Not flagged: "Diva" / "Apply as a Diva" (brand term, neutral on its own); "Blasts"; "Media Vault"; "Fan Sanctuary"; the report reasons list (it is good practice).

Dev-only, not on the live site: seed creator text such as "Private classes at dawn" and the `discreet` visibility value (`src/server/seed/data.ts:39,75`).

### 3c. What copy cannot fix (needs a PRODUCT or business change)

| # | Issue | Why wording doesn't solve it | Change needed |
|---|---|---|---|
| P1 | **There is no rule or enforcement against adult content.** | A policy page that isn't enforced is a false statement | Under Option A: a written line (Q2), the review queue applying it to **every** post (review mode `all`, not only posts with uploads or named participants), a rejection reason for it, and the rule in the creator application review |
| P2 | **Direct messages and paid messages aren't pre-reviewed.** Media in private messages would bypass post review | "We review all content" would be untrue for messages | Keep message attachments and paid messages off (they are off today), or put them through the same review before launch |
| P3 | **Pay-per-unlock on blurred or hidden media** | The mechanic itself is the signal, whatever it is called | Decide whether to launch without it. If kept: show a real, accurate description of what is being bought before purchase, and review every paid post |
| P4 | **No Terms, Privacy Policy, Content Policy, Creator Terms, refund policy, contact details or company identity on the site**, while sign-up asks people to accept them | Can't be reworded; the pages have to exist | Write, have reviewed **[LEGAL REVIEW]**, publish, and link from the footer and both sign-up forms |
| P5 | **All creator content is behind sign-in.** A reviewer can't see what is sold | Underwriters can't approve what they can't see | Give the reviewer a test login, and/or show public sample posts for real creators. This makes Q4 decisive |
| P6 | **Age-assurance and regional-rules features** (`/verify-age`, Phase 10) exist to gate age-restricted content | Under Option A they have no purpose and contradict the policy if switched on | Keep off; note the decision in `DECISIONS.md` |
| P7 | **The project documents say "adult".** (§1a) | If Option A is real, the documents are wrong and will mislead the next person or tool that reads them | Record the decision as a new entry in `docs/DECISIONS.md` and correct `DECISION_REGISTER.md` P-1 and the launch-recovery notes |
| P8 | **Creators' linked socials.** Profiles carry social links; applications are judged on them | A link from a DivaFans profile to an adult page undoes the policy | Under Option A: reject applicants whose linked profiles are adult, and say so in the Creator Terms |
| P9 | **No automated scanning.** Review is one or two owners by hand | Fine at small scale if described honestly; not something to overstate | Describe it exactly as it is (§6c). A hash-matching vendor is already on the to-do list (P-4) |
| P10 | **No age splash gate exists** on the public site | Nothing to remove. Don't add one: a "you must be 18 to enter" screen is itself an adult-site signal | None |

---

## 4. Rewritten copy (Option A only)

Voice kept: short, confident, editorial. Nothing here claims a content rule; the rule lives in the Content Policy. `[categories]` = the true list from Q3.

| Element | Before | After |
|---|---|---|
| Meta description (`brand.ts:14`) | "Exclusive content. Real connections. A private world for creators and their fans." | "Memberships for [categories] creators and their fans." |
| Tagline (`brand.ts:12`) | "Exclusive content, memberships and conversations with creators" | "Memberships, posts and conversations with the creators you follow" |
| Hero headline | "Exclusive Creators" | "Creators worth following" |
| Hero paragraph | "Share exclusive content, grow your fanbase, and build a closer connection with your community on a platform designed for creators." | "Tutorials, behind-the-scenes and members-only posts from [categories] creators. Follow for free, join a membership when you want more." |
| Hero trust badges | "Curated creators · Private by design · Creator first" | "Curated creators · Your details stay yours · Creator first" |
| Primary CTA | "Join DivaFans" | Keep |
| Secondary CTA | "Sign In to Browse" | Keep |
| Navigation | "How It Works · Sign In to Browse · Creator Access · Features" | "How It Works · Sign In to Browse · For Creators · Features" |
| How it works title | "Three steps to a closer connection." | "Three steps to get started." |
| Memberships title | "Choose how close you want to be." | "Choose your membership." |
| Membership levels | "Follow · Member · VIP" | "Follow · Member · Premium" (or keep "VIP" and only drop "VIP room") |
| VIP bullet | "Priority access in the creator's VIP room" | Delete unless a real feature matches it |
| Per-post sales | "Some posts can also be unlocked one at a time." | "Some posts are sold individually." |
| Creator section title | "Your work, your audience, your terms." | Keep |
| Creator section lede | "Creators join by invitation and are verified before their profile goes live. Earnings and payouts start when payments open." | Keep (true today) and add: "Every creator agrees to our Content Policy." (after it exists) |
| Creator tool: Publishing | "…everyone, members, VIPs, or a single paid unlock." | "…everyone, members, Premium members, or as a one-off purchase." |
| Closing eyebrow / title | "Private Invitations" / "Already invited? Your creators are waiting." | "Join free" / "Find the creators you follow." |
| Footer columns | Explore · Creators · Account | Add a fourth, "Legal": Terms · Privacy · Content Policy · Community Guidelines · Refunds · Contact |
| Footer line | "Accounts are for people aged 18 and over." | Keep, plus the company name and registered address (Q5) |
| Sign-up fan card | "Discover exclusive creators, connect with your favorites and unlock premium experiences." | "Follow creators, join their memberships and see their members-only posts." |
| Sign-up creator card | "Build your community, share exclusive content and monetize your audience." | "Build your community and earn from memberships to your work." |
| Explore subtitle | "…subscribe to unlock private rooms." | "…or subscribe for members-only posts." |

---

## 5. Drafted pages

**Status after decision A32:** the adult-content clause is now drafted. Two blanks remain in it: where the line sits (Q2) and the creator categories (Q3). **Don't publish these pages until the enforcement in §3c (P1, P2, P8) is live**, because the pages say it is.

### 5a. Content Policy (partial draft)

> **DivaFans Content Policy**
>
> **Who this applies to.** Everyone who posts, messages or comments on DivaFans.
>
> **What DivaFans is for.** *[HELD: one sentence naming the creator categories — Q3.]*
>
> **Not allowed on DivaFans** *(each of these is already a report reason or an automatic check in the product today)*:
> - Anyone under 18, in any content, and any content that sexualises or endangers minors. We report child sexual abuse material to the authorities. **[LEGAL REVIEW: reporting procedure and NCMEC registration are not complete]**
> - Images or video of a person shared without their consent.
> - Impersonation or a false identity.
> - Harassment, threats or hate.
> - Spam, scams and fraud.
> - Content you don't own or don't have the right to sell.
> - Anything illegal where you or we operate.
> - Asking members to pay or talk outside DivaFans: no links, contact details or other payment services in messages.
>
> **No adult content.** DivaFans does not allow nudity or sexually explicit content: not in posts, messages, profile images, paid posts or anywhere else. *[One or two sentences on where the line sits, e.g. swimwear, lingerie, implied nudity: Q2.]* We don't accept creators whose linked social profiles contain such content. Content that breaks this rule is refused at review or removed, and repeated attempts close the account.
>
> *(Publish only once the review queue applies this rule to every post: §3c P1, P2, P8.)*
>
> **How we enforce this** *(true today)*:
> - Creators join by invitation only. Our team reads every application and checks the applicant's identity before a profile is published.
> - Every post that contains an uploaded photo or video is reviewed by our team before any member can see it.
> - Members can report any post, profile, message or comment. Reports about a possible minor, non-consensual content or illegal content hide the post immediately while we review it.
> - Anyone, with or without an account, can file a takedown notice at /takedown. We aim to act on valid notices within 48 hours. A file we remove cannot be uploaded again.
> - Creators are told why content was refused or removed, and can appeal.
>
> *[To be implemented before this can be claimed: automated scanning; review of media in direct messages; a staffed moderation team beyond the owners.]*
>
> **What happens if you break the rules.** Content is removed; accounts can be suspended or closed. **[LEGAL REVIEW: treatment of unpaid earnings on termination]**
>
> **Contact.** *[policy email — Q6]*

### 5b. Terms: eligibility and content clauses (draft) **[LEGAL REVIEW: whole section]**

> **Eligibility.** You must be at least 18 years old, and old enough to enter a binding contract where you live, to create or use a DivaFans account. This is a condition of holding an account and of the payment services we use. We may ask you to confirm your age and may close accounts that don't meet this condition.
>
> **Your content (creators).** You confirm that: (a) you are 18 or older; (b) you own, or have permission to publish and sell, everything you post; (c) every person who appears in your content is 18 or older and has agreed to appear, and you will give us proof if we ask; (d) your content follows the Content Policy; (e) your content is lawful where you live and where it is sold.
>
> (f) your content contains no nudity or sexually explicit material, as set out in the Content Policy.
>
> **Review and removal.** We review content before and after publication and may refuse, remove or restrict anything that breaks these Terms or the Content Policy.
>
> **Payouts.** *[HELD. No payment provider is approved. If Stripe approves the account, a clause along these lines, using Stripe's own required wording:]* "Payouts to creators are processed by Stripe. To receive payouts you must complete Stripe's onboarding and identity checks and accept the Stripe Connected Account Agreement. DivaFans does not hold your bank details." **[LEGAL REVIEW; fee and schedule from Q10]**

### 5c. Community Guidelines (short; true today)

> 1. **18 and over.** Accounts are for adults.
> 2. **Be respectful.** No harassment, threats or hate, in comments or messages.
> 3. **Keep it here.** Don't share contact details, links or other payment services in messages.
> 4. **Respect creators' work.** Don't copy, record or share members-only posts.
> 5. **Be yourself.** No impersonation. Creators see the name you chose, not your legal name.
> 6. **Report what's wrong.** Use Report on any post, profile, message or comment. Reports are confidential.
> 7. **You're in control.** Block anyone, and opt out of Blasts at any time.

### 5d. Registration age-eligibility copy (true today)

- Tick box (keep): "I confirm I am 18 or older."
- Helper line under it (new): "You must be 18 or over to hold a DivaFans account."
- Creator qualifications: "18 and over. You must be 18 or older to hold an account."
- Avoid: "DivaFans is for adults", "adults only", "18+ content", and any pop-up asking visitors to confirm their age before seeing the site.

### 5e. FAQ entries

True today:
> **Who can use DivaFans?** Accounts are for people aged 18 and over.
>
> **How do creators join?** Creators apply from the Join page. Our team reads every application; approved creators get a personal invite link, and identity and age checks are completed before a profile is published. *(current text, kept)*
>
> **How do I report something?** Use Report on any post, profile, message or comment, or the Report content form in the footer if you don't have an account. We aim to act on valid takedown notices within 48 hours.
>
> **Is content checked?** Every post with a photo or video is reviewed by our team before members can see it.

Held:
> **What kind of content is on DivaFans?** *[Q1, Q3]*
>
> **Can I get a refund?** *[Q9]*

---

## 6. Stripe application language

### 6a–6b. One-sentence category and description: drafted, **not yet usable**

Drafted after decision A32. These become true only when the steps at the top of this report are done; `[…]` blanks need Q3, Q5 and Q10.

**Category (one sentence):**
> "DivaFans is a membership platform where fans subscribe to [fashion, fitness, music, beauty, gaming, lifestyle and art] creators for members-only posts and direct messages; adult content is not permitted."

**Description:**
> "DivaFans ([legal entity], [country]) lets independent creators in [categories] sell monthly memberships and individual posts to their fans. Fans sign up free, follow creators and pay a monthly price set by each creator; DivaFans keeps a platform fee of [x]% and the creator receives the rest. Creators join by invitation only, after our team has reviewed their application and checked their identity. Nudity and sexually explicit content are prohibited by our Content Policy ([link]), and every post is reviewed by our team before it is published. Accounts are limited to people aged 18 and over because account holders enter a paid contract."

Before using it, check each claim: "every post is reviewed" needs P1 built; "[link]" needs the page published; the category list must match the creators who are live.

### 6c. Moderation paragraph (true today; safe to use under either option)

> "Creators cannot self-register: each one applies, is reviewed by our team and has their identity checked before a profile is published. Every post containing an uploaded photo or video is held until a member of our team approves it; this is enforced at database level. Members can report any post, profile, message or comment, and reports concerning a possible minor, non-consensual content or illegal content hide the post immediately pending review. We run a public takedown form with a 48-hour target, and removed files are blocked from re-upload. Review is currently carried out manually by the company's owners; we do not yet use automated scanning."

The last sentence is not flattering, but it is true and should stay in.

Add once P1 is built, and not before: *"Reviewers refuse any post containing nudity or sexually explicit content, and we do not accept creators whose linked social profiles contain it."*

### 6d. Connect note: **HELD**

Draft once the entity (Q5), fee and payout schedule (Q10), countries (Q8) and Q1 are known. Factual points already available: creators are onboarded individually by invitation; prices are $1–$1,000 in USD (default P1); the platform would take an application fee (15% proposed, not confirmed); no payments have been processed.

**If the answer to Q1 is "adult content is allowed":** do not apply to Stripe. Stripe lists adult content among prohibited businesses (already recorded as verified in `DECISION_REGISTER.md:66`). Use a processor that accepts the category.

---

## 7. Consistency checklist (run before submitting anything)

Every line must be true in all six places at once: homepage, Content Policy, Terms, FAQ, footer, Stripe application.

- [ ] The description of what creators sell is word-for-word compatible everywhere, and matches the creators actually live.
- [ ] The creator category list is the same on the homepage, in the policy and in the application.
- [ ] No creator profile, or any social link on a profile, contradicts the Content Policy.
- [ ] "18 or over" appears only as an account-eligibility rule; nowhere as a warning about content.
- [ ] No page mentions "age-restricted content" or a legal age check for content (`Faq.tsx:15`, `/verify-age`).
- [ ] Terms, Privacy Policy, Content Policy, Community Guidelines, Creator Terms and a refund policy exist as pages, are linked in the footer, and are linked from both sign-up tick boxes.
- [ ] The company name, registered address and a contact email in the footer match the Stripe application exactly.
- [ ] The moderation process is described the same way in the Content Policy and the application, and matches what the review queue actually does.
- [ ] Nothing is described that is switched off or unbuilt (scanning, moderator team, age verification, paid messages).
- [ ] Membership names and "unlock" wording are the same in English, French and Arabic.
- [ ] The business model in the application (subscriptions, one-off post purchases, platform fee) matches the features that are switched on.
- [ ] `docs/DECISIONS.md` records the content decision, and the older "adult" wording in the docs is corrected.

---

## 8. What a Stripe reviewer sees today, page by page

1. **Search result or link preview.** "Exclusive content. Real connections. A private world for creators and their fans." First impression: a private paid-content site; the content type isn't stated.
2. **Homepage, top.** "Exclusive Creators", "Private by design", black and gold, a portrait. Still no statement of what creators make.
3. **Explore section.** Fashion, Fitness, Music, Beauty, Gaming, Lifestyle, Art. This is the strongest non-adult signal on the site. The reviewer can't check it: creators are behind sign-in.
4. **Memberships.** "Choose how close you want to be", "VIP room", posts "unlocked one at a time". The mechanics match adult subscription sites.
5. **Privacy section.** Chosen names, expiring links, "private conversations". Reads as anonymity for buyers.
6. **FAQ.** "In some places the law requires an age check… before certain content can be shown." The reviewer now has the site saying, in its own words, that it carries age-restricted content.
7. **Footer.** "Accounts are for people aged 18 and over." No Terms, no Privacy Policy, no Content Policy, no company name, no address, no contact email, no refund policy. For most underwriters the review fails here.
8. **"Report content".** The only policy-like page, and it is about intimate images shared without consent and child sexual abuse material.
9. **Join page.** "Unlock premium experiences"; a tick box accepting Terms and a Privacy Policy that can't be opened.
10. **After signing up as a fan.** "Subscribe to unlock private rooms." Whatever real creators have posted. If the reviewer finds one adult profile, or one link to an adult page, the review is over.
11. **Conclusion a reviewer is likely to reach today:** an unlabelled adult-style creator subscription site with no legal pages. That is a decline, and it would be a decline even for a completely non-adult business, because of item 7.

---

## 9. Items marked [LEGAL REVIEW]

1. The Terms as a whole, including the eligibility clause and creator warranties (§5b).
2. Sign-up currently asks people to accept Terms, a Privacy Policy and rules that are not published (§3b). Whether past acceptances mean anything needs advice.
3. Privacy Policy: lawful basis, retention periods, international transfers (`docs/PRIVACY_AND_RETENTION_REVIEW.md`; open question 5).
4. The takedown wording, and whether it can be widened without weakening TAKE IT DOWN Act compliance (§3a).
5. Child-safety reporting: NCMEC registration and a verified procedure are not complete; the Content Policy must not overstate them.
6. Earnings on account termination; refund and chargeback terms (default PAY2 vs proposed B-5).
7. Stripe Connect payout clause and any Stripe-required wording (§5b).
8. Which countries are served, and consumer-law requirements there (cancellation rights, VAT on digital services).
9. Whether a ban on adult content, if adopted, changes the age-verification and record-keeping analysis in `DECISION_REGISTER.md` §4 (likely simpler, but that is a lawyer's call).
10. Company identity disclosures required on the site in the country of registration.

---

## 10. What was not done or not checked

- The live site (www.divafans.io) was not opened; everything above is from the repository at `c73f793`, which is the deployed code.
- Real creator profiles and their linked socials on production were not looked at (Q4).
- Which safety features are switched on in production was not checked.
- French and Arabic strings were checked for the same terms but not line by line.
- Signed-in Studio and owner screens were not audited; a Stripe reviewer doesn't normally see them.
