TITLE: The graveyard of ideas that didn’t work
INTRO: Ideas that win Elo in strong engines and came out zero or negative in mine. A tombstone for each, and a turban on every stone.
COVER: blog/kapaklar/03-mezarlik-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

There is a side of chess programming you don't see much on social media. You read about an idea. The idea is beautiful, logical, has a cool name, has a page on the Chess Programming Wiki and is used in every strong engine in the world. You sit down one evening and implement it. Overnight your computer plays thousands of games. In the morning you get up and look at the result:

**+0.4 ± 7.1 Elo.**

In other words, nothing. In statistics speak: "maybe a bit better, maybe a bit worse, most likely the same". A whole night, a pasha's sleepless divan, and the result is zero.

This post is in memory of those ideas. Before we tour the graveyard, I need to tell you what killed them.

## The executioner: SPRT

The only honest way to know whether a change makes the engine stronger is to play the new version against the old one for a lot of games. But how many? 50 is not enough; luck is so big that two identical engines can easily show a 30 Elo gap over 50 games. 10,000 games gives a clear answer, but you can't spend days on every experiment.

The answer is **SPRT**, the sequential probability ratio test. The test asks two questions up front: "does this change gain at least this much Elo, or nothing at all?" After every game it weighs the evidence. The moment the evidence tips far enough to one side, it stops and gives its verdict: **ACCEPT** or **REJECT**. Sometimes it decides in 300 games, sometimes it takes 3,000.

My rule is simple: **nothing goes into the engine without being measured.** No matter how pretty it is. No matter whose engine it worked in.

The tests run at night on my Windows desktop. The first thing I do in the morning, before coffee, is check the results. Some mornings go well. Most mornings I put up another stone in this graveyard.

Let's take a walk.

---

### Singular extensions

*Here lies the idea that realised the best move was truly the only good move, and thought about it deeper.*

Magnificent on paper. If one move is much better than all the others, it is probably critical. Search it one ply deeper. Considered a backbone of modern engines.

In mine: **+0.4 ± 7.1 Elo.** Zero. Either Vezir already saw those critical moves deep enough, or my implementation couldn't win back the extra time it spent. I still don't know which. Neither does the tombstone.

### Correction history

*Here lies the idea that remembered which pawn structures fooled the evaluation and tried to correct them.*

The idea: the engine evaluates a position, then the search finds something quite different. Write that difference into a table keyed by pawn structure, and correct the evaluation by that much next time. A pasha who learns from his own mistakes. How romantic.

In mine: **−5.6 ± 9.1 Elo.** Slightly negative. Probably there weren't long enough games and searches to fill the table, or the neural network was already making those corrections itself.

### Aggressive null-move pruning

*Here lies the idea that took "even if I pass, my opponent can't do anything" a little too seriously.*

Null-move pruning is already in Vezir and it works very well: if you can pass your turn and the opponent still can't hurt you, the branch is good enough, stop looking. So I thought: "if I prune harder, it'll be faster."

In mine: **REJECTED.** Faster, yes. But some of the branches it pruned contained real dangers. An overconfident pasha had silenced exactly the advisor he needed to hear.

### LMR 2.25

*Here lies the setting that thought it knew better than me how to treat the moves at the end of the list.*

LMR searches moves late in the ordering more shallowly, because they are usually bad. How much more shallowly? That depends on a constant. I set it to 2.25: **REJECTED.** I set it to 1.75: neutral. The value in the middle was already fine. Sometimes the best setting is the one you started with, and the only way to learn that is to spend two nights.

### Narrow window

*Here lies the idea that hoped to save time by starting the search with a narrower window.*

Aspiration windows: start with a narrow range around the previous search's result and widen it if it fails. I narrowed my window to 15 centipawns.

In mine: **+1.8 ± 7.3 Elo.** Inside the noise again. This stone just says "maybe".

### The mirrored network

*Here lies the network that beat everyone on paper and lost to everyone in games.*

I told this one in the last post, but it deserves a place in the graveyard. The mirror-symmetric network had lower validation loss and lost **−113 ± 47 Elo** to the plain network. It has the biggest stone in the graveyard. And the fanciest turban.

### Fifty-move scaling

*Here lies the idea that learned not to get excited about positions that are obviously heading for a draw.*

This is the newest one, the soil is still fresh. Pull the evaluation towards zero as the fifty-move rule approaches: "I'm three pawns up, but nobody has captured anything for 40 moves, maybe I'm not that far ahead." Plus a separate scaling for drawish endgames.

The result was interesting. When Vezir was ahead, his draw rate dropped from 22% to 16.5%. So he really did fall into fewer draws. But the overall score didn't change: **−4 ± 18 Elo** over 760 games. Both together: **−9 ± 19**. Fewer draws, but the same score. I haven't fully buried this one; one day I'll dig it up again for longer time controls. For now the stone says "temporary".

### Multi-move pondering

*Here lies the greedy idea that tried to think ahead about all of the opponent's likely moves.*

This one never even played a match. Pondering means thinking on the opponent's time about the move you expect them to play. I said, "why only one move? Think about the three most likely ones." I worked it out on paper: with the time split three ways, each one stays so shallow that thinking deeply about a single move comes out better on average. It died on the calculation and arrived at the graveyard on a stretcher.

---

## Leaving the graveyard

None of these ideas are bad. Most of them have been working for years in engines far stronger than mine. But the value of a technique depends on the rest of the engine. An idea that gives +20 Elo in another engine can give zero in yours, because your engine has already closed that gap some other way, or is not yet strong enough to reach it.

So "everyone does it" is not a reason. It is a hypothesis to test.

And I should say this too: the graveyard is crowded, but it isn't the whole story. Ideas were accepted in the same process. Searching with two threads (Lazy SMP): **+83 Elo**. The second neural network: **+68**. And a **+159** won without adding any chess knowledge, just by using the clock more wisely. That one comes two posts from now.

In the next post, it's not the engine but the bot that gets into trouble. Including how a single mouse click lost a game.

Rest in Elo.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
