# Decisions

Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build a USDT wallet that limits what a thief can take from your phone · 2026-12-25 · accepted

**Context:** People keep savings in wallets on phones that can be taken by force. The phone shows the whole balance and can send all of it.
**Decision:** Build a wallet for USDT on BNB Chain where the phone can send a small amount a day, and the rest is hidden and out of its reach. It is built on NEAR confidential intents.
**Alternatives:** The same product on a testnet with encrypted contracts: it could also delay a raised limit, but no real money would move. Kept as the fallback.
**Consequences:** Everything depends on NEAR's Agent API, which is an experimental mainnet beta behind a partner key. If there is no key by 30 December, or the live test fails by 31 December, the fallback takes over.

## D-002 · The name is Bluetail, and the claim is one sentence · 2026-12-25 · accepted

**Context:** The claim has to survive a sceptic and be the same everywhere.
**Decision:** "Whoever takes your phone gets today’s limit, and can’t see what’s left." The name comes from blue-tailed skinks: the bright tail draws the attack, comes off, and the body gets away.
**Alternatives:** Stayput and Shishi were also free. Neither carries the mechanism.
**Consequences:** The claim is about money, never safety. Copy may say a tail "grows back", never "grows back blue": regrown tails are often duller. Name and claim live only in `src/lib/site.json`.
**Evidence:** Bateman, Fleming and Rolek (2014), ["Bite me: Blue tails as a 'risky-decoy' defense tactic for lizards"](https://espace.curtin.edu.au/handle/20.500.11937/36855)

## D-003 · One Next.js app, no wallet connection · 2026-12-25 · accepted

**Context:** The product needs a home screen, a phone screen, a public page and a small server that holds NEAR's partner key.
**Decision:** One Next.js app on Vercel. The browser's own key features do the signing: a passkey at home, a key made on the phone. No browser wallet, no seed phrase, no contract of our own.
**Alternatives:** A native app would protect the phone key better, but nobody can open one from a link, and an app store review is outside our control.
**Consequences:** The phone key lives in the browser's storage. It can't be exported, but clearing the site's data deletes it, so the home key must always be able to set up a new phone.

## D-004 · The daily limit is counted in USDT, not dollars · 2026-12-25 · accepted

**Context:** NEAR offers two daily limits: a dollar budget and a limit per asset.
**Decision:** Use the limit per asset (`limits.daily`).
**Alternatives:** The dollar budget resets at a fixed time, so a thief who waits for the reset can take two days' money within minutes. It also needs a live price. It is checked by one layer; the per-asset limit is checked by two.
**Consequences:** The API doesn't report how much of the limit is left, so the app works it out from the payment history. Each payment counts for 24 hours after it completes.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"

## D-005 · The home key never lives on the phone, and synced passkeys are refused · 2026-12-25 · accepted

**Context:** One signature from the home key can change the rules at once. If that key is on the phone, the limit means nothing. A passkey made on a laptop can also appear on the phone when it syncs through iCloud or Google.
**Decision:** At set-up, read the passkey's "backup eligible" flag and refuse any passkey that can sync. Say why, and what to use instead.
**Alternatives:** A warning only. Rejected: the claim would be false for anyone who ignored it.
**Consequences:** Some people will need a security key or a computer that keeps passkeys on the device. A visitor without one gets a trial wallet, clearly labelled as not protected.

## D-006 · The phone is told one plain refusal, and never the total · 2026-12-25 · accepted

**Context:** NEAR's refusals say why, and some include the exact balance: `insufficient_balance` carries the amount available, and so does a preview.
**Decision:** The server answers a failed payment in one of six plain words (`src/lib/refusal.ts`). "Over the limit" and "not enough money" get the same word, so asking for more never measures the balance. No amount, no wording from NEAR and no list of deposits is ever passed on.
**Alternatives:** Passing on NEAR's errors, which are clearer for debugging. They go to the server's log instead, without amounts.
**Consequences:** Tests must fail if a balance field ever reaches a phone response.

## D-007 · The demo phone's key is public on purpose · 2026-12-25 · accepted

**Context:** A visitor should be able to test the claim, not just read it.
**Decision:** The public page hands every visitor the demo phone's real key. Payments are signed in the visitor's browser, exactly as on a real phone. NEAR refuses anything over the limit.
**Alternatives:** Signing on our server. Rejected: a refusal could then be ours, not NEAR's.
**Consequences:** The most the demo can ever cost is its own daily limit. The key is served by the app, never committed. The home key for the demo wallet stays offline.

## D-008 · USDT on BNB Chain, one phone, nothing else · 2026-12-25 · accepted

**Context:** The first version should do one thing completely.
**Decision:** One asset, one chain, one phone per wallet. Send, receive, set the limit, cancel the phone.
**Alternatives:** More tokens would mean a limit in dollars, which D-004 rejects. Several phones would share one limit, which makes "today's limit" harder to explain.
**Consequences:** Anything else needs a new decision.

## D-009 · Raising the limit raises it for the phone too, so the home screen says so · 2026-12-25 · superseded by D-023

**Context:** NEAR gives a wallet one policy, shared by every key, and allows one change every 10 minutes. A large payment from home needs the limit raised, and while it is raised the phone could send that much as well.
**Decision:** For a large payment or to move everything out, the home screen cancels the phone's permission first, raises the limit, pays, then sets both back. Each step says what it does.
**Alternatives:** A second wallet for savings. Rejected: it brings back the two-wallet trail this product removes.
**Consequences:** A large payment takes several signatures at home. That is slower on purpose, and the screen shows which step comes next.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"

## D-010 · A free Vercel address, chosen before the first wallet · 2026-12-25 · accepted

**Context:** A home key is tied to one web address for good. The first version won't use a bought domain.
**Decision:** The site lives at a free address on Vercel. First choice: `bluetail-wallet.vercel.app`, which nobody was using on 2026-12-25. It counts as ours only once the project exists and answers there.
**Alternatives:** A bought domain. It would outlive a change of host, but costs money every year from the first day.
**Consequences:** Moving to another address later means new home keys and new wallets. `vercel.app` is on the Public Suffix List, so a passkey made on our address can't be used by another site on Vercel.
**Evidence:** `docs/CONTEXT.md`, "NEAR Agent API"

## D-011 · The look is The Doorway · 2026-12-25 · accepted

**Context:** Three directions were drawn as full pages at phone and laptop size, all showing the same thing: what the phone can reach, and what it can't see.
**Decision:** A blue wall with one small lit doorway. Blue 10¢ coins outside are today's money, and their number is always what's left. Gold is the money at home, and appears only on the public page and at home. The phone's own screen, for owners, will be blue only: no doorway, no gold, no hint of a room.
**Alternatives:** *The Window*, a bank envelope whose window shows one figure: quiet, more like post than money, and taking money from it gives you little to watch. *Behind Glass*, savings blurred behind ribbed glass: it hints that there is more, which is wrong on a phone someone else is holding, so the phone would have needed a second look. Ribbed glass is also a passing trend.
**Consequences:** Blue and gold mean money and are used for nothing else. The main button is night navy, so it stays the strongest thing in the panel without colour. States differ in word and shape: Sent is an outline, Arrived is filled, Refused is a coin against a wall, Failed is a broken coin.
**Type:** Funnel Display for headings and figures, Hanken Grotesk for text, both from Google Fonts under the SIL Open Font License. Funnel Display's round, heavy figures read as coins do, and it was chosen beside Newsreader and Geist on the real page.

## D-012 · The claim ends "and can’t see the rest" · 2026-12-25 · accepted

**Context:** The page says "Left today $0.80" under a headline that ended "can’t see what’s left". The two contradicted each other.
**Decision:** "Whoever takes your phone gets today’s limit, and can’t see the rest." This replaces the sentence in D-002. The name and the reasons there still stand.
**Alternatives:** Renaming "Left today". Rejected: it's the plainest name for the figure people look at most.
**Consequences:** The sentence lives in `src/lib/site.json`. Every other copy must match it word for word.

## D-013 · The demo wallet's home view is public, on its own page · 2026-12-25 · accepted

**Context:** A visitor who has tried to rob the phone should then see what it didn't show them. But the public page must never receive the balance.
**Decision:** `/home` shows the demo wallet's real balance, read from NEAR, to anyone. It can't change anything. The public page never loads it ahead of a click, and a test fails if a balance appears in any answer to the page or to a phone.
**Alternatives:** Revealing it inside the public page. Rejected: the balance would then be sitting in the page while it claims the phone can't see it.
**Consequences:** The demo wallet's balance is public knowledge. No other wallet has such a page. Money taken goes to our own test address unless the visitor gives theirs, so the page says "You took $0.10", not "You got".

## D-014 · The scene is rendered once, and one coin moves live · 2026-12-25 · accepted

**Context:** The doorway has to look right on an ordinary phone, load fast and never show a wrong number of coins. Our own rule says interface motion runs live, never as a video.
**Decision:** Every count of coins (0 to 10) and of gold stacks (0 to 48) is its own finished picture, and a visitor only loads the one they see: 7 to 41 KB for the doorway, up to 123 KB on a phone and 256 KB on a laptop for a full room of gold. The one coin that rolls is drawn live on a canvas from pictures of it taken along its path, with its "10¢" turned as it rolls. It moves only when NEAR says a payment arrived. When NEAR refuses, a gold coin comes to the doorway and stops dead.
**Alternatives:** A live 3D scene: heavier to load, slower on cheap phones, and with poorer light. A video: it couldn't start from any count, or stop.
**Consequences:** With reduced motion on, the picture changes and nothing moves. Changing the scene means rendering the set again. Beyond $48.99, the room stays full and the page says the rest isn't drawn.

## D-015 · An unclear payment is called unclear · 2026-12-25 · accepted

**Context:** When an answer is lost, the page repeats the same payment. NEAR's documentation says that neither a refusal of the repeat nor an empty search proves the first one didn't go. The page used to believe some of those refusals, and kept asking for ever about the rest.
**Decision:** After a lost answer, only the payment's own status settles it. The page looks it up by its key, repeats it with the same key and permission, and stops after about three minutes. It then says "Unclear": if it went, it comes off what's left today. "Nothing moved" is only said when NEAR has proved it.
**Alternatives:** Asking for ever leaves the button stuck. Believing the refusal could call money safe that has gone.
**Consequences:** Someone can choose to pay again while the first is unclear. The daily limit still holds, and the page says what it doesn't know.
**Evidence:** [NEAR's status and errors guide](https://docs.near-intents.org/integration/agent-api/status-and-errors); `src/lib/take.test.ts`

## D-016 · Corrections to D-006 and D-007 · 2026-12-25 · accepted

**Context:** Two sentences in earlier entries were too strong.
**Decision:** D-007 said the most the demo can ever cost is its own daily limit. It's the daily limit each day, and never more than the wallet holds. D-006 said asking for more never measures the balance. A refusal never gives an amount, but if the wallet holds less than what's left today, a refusal can hint at that.
**Consequences:** The demo wallet has to hold more than its daily limit, or the page shows money left that NEAR won't send.

## D-017 · The middle amount is $0.30 · 2026-12-25 · superseded by D-034

**Context:** The page offers two amounts that are refused and one that isn't. The demo wallet will hold about $0.50. Refusing $5 from a wallet without $5 shows nothing about the limit.
**Decision:** Offer $50, $0.30 and $0.10, with a limit of $0.20 a day and $0.10 a payment. While the wallet holds $0.30 or more, only the limit can explain that refusal, and the home view says so. It says nothing when the money wasn't there.
**Alternatives:** Keeping $5 and holding more than that in a wallet whose phone key is public.
**Consequences:** The wallet has to be topped up before it falls below $0.30.

## D-018 · A phone is let in with a code, sealed notes and a number · 2026-12-25 · accepted

**Context:** At set-up the computer needs the phone's public key, and the phone needs to know which wallet it pays from. Neither may trust our server to pass those on honestly.
**Decision:** The computer shows a code holding a random secret. The phone scans it, makes its own key and leaves a note for the computer on our server, sealed with that secret. Each note can be written once and lasts an hour. Both screens then show the same four digits, worked out from the secret and the phone's key, and the owner says whether they match before anything is signed. The secret sits after the `#` in the link, so it never reaches our server, and the page takes it out of the address bar.
**Alternatives:** Typing a code into the phone: slower and easier to get wrong. Plain notes: our server could swap in its own key.
**Consequences:** If someone else scans the code first, the owner's phone is told so and the owner makes a new one. A phone that already has a wallet asks before a new code can replace it, because anyone can send a link.
**Evidence:** `src/lib/pair.test.ts`

## D-019 · Home opens with the home key, for half an hour · 2026-12-25 · accepted

**Context:** The owner needs to see the balance at home. The phone knows the wallet's ID, so an ID can't be what opens it.
**Decision:** The home key signs a question from us. We find its wallet at NEAR by a fingerprint of the key's name, check the signature against the owner NEAR has on record, and give the browser a pass for 30 minutes. Scripts on the page can't read the pass. We keep no accounts and no database.
**Alternatives:** A password: one more secret, and one that can be told to someone.
**Consequences:** Changing the partner key locks everyone out until they answer again. A home key that can copy itself is refused here too, not only when it's made.
**Evidence:** `src/lib/home-proof.test.ts`, `src/lib/home.test.ts`

## D-020 · One limit, not two, and a permission that ends within a year · 2026-12-25 · accepted

**Context:** NEAR takes a cap on the day and one on each payment, and lets a phone's permission last at most 365 days.
**Decision:** An owner chooses only the day's limit, from $0.10 to $10,000. A single payment may use all of it. The phone's permission lasts 364 days, and set-up shows the date it ends.
**Alternatives:** Asking for both caps: a second number to explain, which doesn't change what a thief gets in a day.
**Consequences:** One refused payment tells the owner about one number. After a year the phone has to be let in again.

## D-021 · Set-up stays closed until it's switched on · 2026-12-25 · superseded by D-035

**Context:** Set-up lets anyone put real money into a beta that nobody has audited. Changing the limit, cancelling a phone and moving savings out aren't built yet.
**Decision:** `/setup`, signing in at home and the pairing notes work only while `OWN_WALLETS=open`. The live site doesn't set it.
**Consequences:** A visitor to `/setup` is told it isn't open yet.

## D-022 · BNB Chain says whether an address was used · 2026-12-25 · accepted

**Context:** Each address NEAR gives takes one payment. In the first real test, NEAR's history went on calling a paid address unpaid for minutes, so home could have offered it again.
**Decision:** Before an address is offered again, our server asks BNB Chain whether it holds USDT or has ever sent anything on. If it has, or if the chain doesn't answer, the wallet gets a new address.
**Alternatives:** A new address every time: NEAR allows 100 a day, and a page left open could use them up. Waiting for NEAR's history: that's the gap this closes.
**Consequences:** One more service to reach. When it's down, addresses are used up faster and nothing else changes.
**Evidence:** `src/lib/receive.test.ts`

## D-023 · A payment from home opens a way to one address, not a higher limit · 2026-12-25 · accepted

**Context:** Rules at NEAR apply to every key at once, so a limit raised for a large payment from home is raised for the phone too. D-009 answered that by cancelling the phone first.
**Decision:** The home key signs rules that name the payment: this amount, to this one address, nowhere else. A key made in the computer's browser, let in for an hour at most, sends it, and is ended and deleted afterwards. Then the owner signs the everyday rules back, exactly as they were. Our server checks that the hash the home key signs stands for the rules on screen. A phone can be cancelled at any time without a signature, because that only takes a permission away. A new phone takes the old one's place: the old one ends first.
**Alternatives:** D-009: every large payment would mean pairing the phone again. A second wallet for savings: rejected there, for the trail it leaves.
**Consequences:** The home key signs three times for a large payment. The phone is paused until the limit is back, and what left from home counts towards its day. NEAR takes one change of rules every few minutes, so the last signature may have to wait. While it's paused, the phone is told only that, never the amount. If the owner walks away half way, money can go only to the address they chose.
**Evidence:** `src/lib/changes.test.ts`, `src/app/api/no-balance.test.ts`, [the real service](evidence/2026-12-25-from-home.md)

## D-024 · The public wallet has a limit for the hour, and a spare · 2026-12-25 · accepted

**Context:** Judges visit at different times and nobody is watching. With only a day's limit, the first visitor could use it all up in a minute. And once the wallet holds less than $0.30, a refusal no longer proves that the limit did it (D-017).
**Decision:** The rules for the public wallet also cap each hour, and NEAR enforces that with the rest. The page says when it's the hour that's used up, and when the next payment can go. A second wallet can stand by: our server opens it only when NEAR says the first holds under $0.30, is locked, has lost its phone or has no rules in force. A used-up limit never brings in the spare, because that's the claim at work. If NEAR doesn't answer, the first stays open. Owners' own wallets have a day's limit only.
**Alternatives:** Counting visitors on our server. Rejected: the refusal would then be ours, not NEAR's. Swapping wallets by hand: someone would have to notice first.
**Consequences:** In front of `/api/`, Vercel also stops one address after 120 requests a minute. Following one payment takes about 30, and a computer and a phone being paired over the same Wi-Fi share one address, so a lower number would stop real people.
**Evidence:** `src/lib/demo.test.ts`, `src/lib/today.test.ts`

## D-025 · The reveal is the same doorway, from inside · 2026-12-26 · accepted

**Context:** A wallet with a dollar in it was one small stack in a large empty room, on the page the whole demo leads to. That is about what the public wallet holds.
**Decision:** Under ten dollars, the money at home stands inside the first page's own doorway: the blue day outside, the sun through the arch, the stack in its light. Each arch shows the other page's colour, so going from one page to the other goes through it. The old page grows around its doorway until that colour fills the screen, then the new page is there. From ten dollars on, the room is seen from above, as before (D-014).
**Alternatives:** Keeping more money in the public wallet so the room looks fuller: more to lose, and it hides the problem for every small wallet. A closer look at the empty floor: tried, and it had nothing to do with the first page.
**Consequences:** 19 finished pictures, plus the loose coins laid in front of the stacks. A visitor loads one or two. With reduced motion on, or without a doorway in view, the pages fade. Set-up uses the same room.

## D-026 · The logo is a dark doorway with today's coin outside it · 2026-12-26 · accepted

**Context:** The name was plain text, and the browser tab still showed the framework's own icon.
**Decision:** One drawing: a doorway you can't see into, and a blue coin on the same floor just outside it. Together they are the "b" of Bluetail. The door takes the colour of the text around it. The coin is always the blue of today's money.
**Alternatives:** A coin with a doorway cut in it: clean, but it says nothing about inside and outside, and looks like a keyhole. An arch whose end has come off as a coin: closest to the name's story, but it reads as an "n" or an "r". A drawn lizard: no, the name isn't the product.
**Consequences:** The same mark is on every page, the phone's own screens included. It is the same for everyone, so it hints at nothing about a wallet. No gold in it, because gold is money at home. The tab icon is placed so the door's sides fall on whole pixels at 16 and 32.
**Evidence:** `src/components/logo.tsx`, `src/app/icon.svg`

## D-027 · From ten dollars on, a coin at home is worth $1 · 2026-12-26 · accepted

**Context:** Under ten dollars the reveal was the doorway from inside (D-025). From ten dollars on it was another picture, an empty room seen from above, and the way back only faded.
**Decision:** The doorway at every sum. Under $10 a gold coin is 10¢ and a stack is $1. From $10 a coin is $1 and a stack is $10, and each coin says so. What's smaller than one coin isn't drawn, and the page says that. From $100 the room is full: nine stacks, and the page says the rest isn't drawn.
**Alternatives:** More stacks in the same room: forty of them hide the doorway, and nobody counts forty. Coins of 10¢ and $1 together: adds up exactly, but two sizes of money in one picture have to be explained.
**Consequences:** Replaces the second half of D-025, and the room from above (D-014) is gone with its 48 pictures. A wallet that passes $10 shows fewer coins than just before, each worth ten times as much.
**Evidence:** `src/lib/gold.test.ts`

## D-028 · The first page explains itself, below the robbery · 2026-12-26 · accepted

**Context:** A visitor was refused, and nothing on the page said who refused, why the rest stays hidden, or what isn't ready. All of that was only in the README.
**Decision:** Three short sections under the first screen: who said no, why two ordinary wallets don't do this, and what's true today, with the limits as plainly as the parts that work. The first screen is unchanged, except for one link down.
**Alternatives:** A page of its own: one more click, at the moment the question comes up. Words beside the robbery: they'd be in the way of it.
**Consequences:** Every line there is a public claim, so each one needs a row in `docs/EVIDENCE.md`.
**Evidence:** `src/components/how.tsx`

## D-029 · A press counts from the moment the button can be seen · 2026-12-26 · accepted

**Context:** The page is on screen up to a second before its code is, and up to two on a slow phone. A press in that time loaded the page again: nothing was asked for, and nothing said so. An amount chosen in that time wasn't noticed either. And a page loaded again half way through a $50 try went on "Checking" for three minutes, then said "Unclear".
**Decision:** A few lines in the page itself keep an early press and show it on the button. The page's code then carries it out, once, for the amount that was chosen. After a lost answer the same payment is still repeated under the same key, and a refusal of the repeat still settles nothing, with one exception: when it's more than NEAR lets this phone send at once. Every try meets that same rule, so the lost one can't have gone through either.
**Alternatives:** A button that stays off until the code is there: the first thing a visitor meets would be a button that doesn't work. React's own way of keeping early presses: it shows nothing while it waits, and it would be a second way to start a payment.
**Consequences:** An early press for $0.10 takes real money, like any other. One on "Send it to my own address" is still lost.
**Evidence:** `src/lib/take.test.ts`

## D-030 · The page says who it's for, right after the refusal · 2026-12-26 · accepted

**Context:** The first page showed the claim and explained the refusal, but never said who needs this. The README had one line on it.
**Decision:** The first section under the robbery is about the people it's for: what a man in Lagos said happened to him, in his words and with the source, beside two phones. One is full of gold, and one shows a single blue coin. Under it, one line on why hiding the balance behind a second PIN isn't enough. It's the only dark part of the site, because it's the only part about the street and not the wallet. The link "How it works" starts there.
**Alternatives:** Figures about attacks: the count we found is mostly break-ins at home, where a key kept at home doesn't help. The same story on the first screen: it would stand between a visitor and the robbery. A line of our own about danger: we'd be the ones saying it.
**Consequences:** His app names are replaced with "[wallet]", because it could have been any of them. Our phone in the picture shows only what the real one does: blue, with no doorway and no gold.
**Evidence:** `src/components/how.tsx`, C-10 to C-14 in [EVIDENCE.md](EVIDENCE.md)

## D-031 · What we're leaving out before the deadline · 2026-12-26 · accepted

**Context:** A full check of the build against the judging criteria turned up more ideas than there's a reason for.
**Decision:** No separate landing page: the robbery is the first screen, and a page before it would be a click before the proof. No new features: what's missing is evidence and explanation. The limit of 120 requests a minute for one address stays as it is: five visitors at once were each refused by NEAR within 1.3 seconds.
**Consequences:** These stay settled unless something new is found.

## D-032 · Who it's for is told through a habit, not an incident · 2026-12-26 · accepted

**Context:** D-030 told one person's story. It drew attention to who had done it, and away from what the wallet does. It also set the wrong tone: Bluetail has no quarrel with anyone.
**Decision:** The section starts with something people already do. Three in ten Brazilians leave the phone with their bank apps at home, and go out with a cheap one. The same two phones stand beside it, each with its place: an ordinary wallet is one to leave at home, and Bluetail is one to carry. No person and no institution is blamed, on the page, in the README or in the film.
**Alternatives:** The same story with parts left out: the source would still tell the rest. A robbery told in detail: frightening, and we don't sell fear. Only our own words, with no source: a claim about people that nobody could check.
**Consequences:** Replaces the story in D-030. The rest of that decision stands. The habit is about bank apps, so the README also says why a wallet needs this more: a bank can set a limit on your account, and on BNB Chain there's no bank to do it.
**Evidence:** `src/components/how.tsx`, C-10 to C-17 in [EVIDENCE.md](EVIDENCE.md)

## D-033 · The first page ends with a footer · 2026-12-26 · accepted

**Context:** The first page stopped after "What's true today". Someone who had read that far had one way on, back to the robbery, and no way to a section they'd passed.
**Decision:** A footer with the claim, a link to each section and to what's at home, what it's built on, and that nobody has audited it. The logo stands on the page's last line, as the doorway in the picture stands on its floor. It's on the first page only.
**Alternatives:** The same footer everywhere: the phone's screens are an app and need the room, and the page at home ends at its own floor. Links to the code and to X: they'll be added when both are public.
**Consequences:** Every link in it goes somewhere real, and a check follows each one.
**Evidence:** `src/components/footer.tsx`

## D-034 · The amounts are $5, $1 and $0.10, and the wallet holds more than $5 · 2026-12-27 · accepted

**Context:** The page offered $50 to a wallet holding about a dollar. It would have been refused with no limit at all, so the refusal proved nothing. And $0.30 was refused under "Left today $0.50", which looks like a mistake: it was over the limit for one payment, not for the day.
**Decision:** Offer $5, $1 and $0.10, and keep more than $5 in the public wallet. Both refusals are over everything the phone could send in a day, and the page at home can then say that the money was there. The spare opens when it's the better of the two. That is when it holds $1 and the first doesn't, or when it can still pay and the first can't pay at all.
**Alternatives:** Refusing $1 with no money added: after one or two visitors the wallet would hold less than that. Raising the limits instead: more to lose each day, and the same doubt about $50.
**Consequences:** Replaces D-017, and the $0.30 in D-024. The public wallet is topped up before it falls below $5. Below that, the page at home stops saying that the $5 was there.
**Evidence:** `src/lib/demo.test.ts`, `src/lib/amounts.ts`

## D-035 · Anyone may make a small wallet, once there are terms to show · 2026-12-27 · accepted

**Context:** Set-up works and was closed (D-021), so nobody but us could make a wallet. What it was waiting for is built: changing the limit, cancelling a phone and sending everything out. Two things still stood in the way. Closing set-up also closed home, so an owner's money would have been out of reach until we opened it again. And NEAR asks that an owner sees its Owner Terms and OutLayer's terms before signing, and that we keep proof they accepted. We can't find either published.
**Decision:** Set-up can open to everyone, with these rules. Home opens for whoever has a wallet, whether or not new ones can be made. The day's limit goes up to $20, and the page asks owners to keep less than $20 at home. Both sets of terms are linked above the signature, and the wallet's name at NEAR says which day's terms its owner accepted. While either link is missing, set-up stays closed, whatever the switch says.
**Alternatives:** Opening without the terms, with only our own warning: NEAR asks for more than that. Keeping it closed until an audit: then nobody can check that it works for them. A hard cap on what's at home: an address on BNB Chain takes whatever is sent to it.
**Consequences:** Replaces D-021, and the $10,000 in D-020. NEAR makes 100 wallets a day for us, and the page says so when they run out. A home key works at one web address only, so the site has to stay up for as long as anyone keeps money in it.
**Evidence:** `src/lib/set-up.test.ts`, `src/app/api/no-balance.test.ts`

## D-036 · Set-up stays closed through judging unless the terms turn up · 2026-12-27 · accepted

**Context:** D-035 lets set-up open once there are terms to show. We've found neither set, and an answer may not come in time.
**Decision:** We plan as if it won't. The site, the README and the film say that making your own wallet is closed. The site says why, and sends visitors to the public wallet, which anyone can try to rob.
**Alternatives:** Opening with only our own warning: people would sign without seeing what they accept. Waiting for an answer before finishing: everything else would wait too.
**Consequences:** If the links arrive before the deadline, set-up can open under D-035.
