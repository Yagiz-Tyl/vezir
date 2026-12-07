TITLE: Here lie good ideas: a graveyard of engine features that didn’t work
INTRO: Eight ideas that have worked in strong engines for years and gained Vezir nothing. A tombstone for each.
COVER: blog/kapaklar/03-mezarlik-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

There's a side of engine writing nobody brags about. You read about an idea. It makes sense, it has a cool name, strong engines have used it for years. You sit down one evening and write it. All night the computer plays the new version against the old one. In the morning you check: nothing. Or worse, the engine got weaker.

This part is dedicated to the memory of those ideas. The eight tombstones on the cover are the eight ideas in this post. Before the tour, let me explain what killed them.

## How an idea dies

The only honest way to know whether a change made the engine stronger is to play the new version against the old one, many times. But how many games? Luck plays a bigger role in chess than people think. Either of two equally strong engines can easily win a 50-game match. Catching a small difference takes thousands of games; even 10,000 games only pin a small difference down to about ±5 Elo. You can't spend days on every idea.

For this I use a test called **SPRT**¹. After every game, it weighs the evidence. The moment the evidence leans far enough one way, it stops and gives its verdict: accept or reject. Sometimes it decides in a few hundred games, sometimes it takes a few thousand.

My rule is simple: **no change goes into the engine without being measured.** However good it looks.

To read the tombstones, you only need two things:

- A number like **+0.4 ± 7.1** is the difference the test found. The first number is the estimate; the part after ± is the uncertainty². “+0.4 ± 7.1” means the real difference is somewhere between losing about 7 Elo and gaining about 8. Most likely zero.
- **REJECTED** means the test stopped and concluded “this change doesn't make the engine stronger.” Its effect is most likely zero or negative.

One more note: some of these stones date from the engine's earlier JavaScript days. Those ideas were measured on that version, and died there.

Let's take the tour. Left to right.

---

### 1. Singular extension

In some positions there's only one move that saves you, and everything else loses. When you find a move like that, you double-check it. That's the idea: think about the one good move a little deeper than usual, because the game probably hinges on it.

The verdict: **+0.4 ± 7.1.** No difference at all. Either Vezir already saw those critical moves deeply enough, or the cost of the extra thinking ate up the gain. I still don't know which.

### 2. Correction history

If you keep telling yourself “I'm fine in this structure” and keep losing in it, sooner or later you'll see that structure and think “careful, don't overrate it.” That's the idea: when the engine's first impression says “good” and deeper thought shows the position is actually bad, it notes the mistake. Next time a similar position comes up, it corrects its first impression accordingly.

The verdict: **−5.6 ± 9.1.** Slightly negative, but within the uncertainty. Most likely Vezir's neural network was already making those corrections on its own, and the extra bookkeeping only slowed things down.

### 3. Aggressive null move

Vezir has a shortcut that works very well: “Even if I give my opponent a free extra move, they can't hurt me, so this position is good and there's no need to think further.” It's called the **null move**³. I tried using this shortcut more aggressively, reaching the “they can't hurt me” verdict with less checking.

The test **rejected** it. Vezir did think faster, but in some of the places where it declared “no danger” and moved on, there was danger. Remember that Vezir's weak spot was zugzwang: positions where you'd love to pass but can't. A shortcut built on “what if I pass?” goes wrong exactly there.

### 4. LMR 2.25

When time is short, you properly calculate the first three of the ten moves that come to mind and only glance at the rest. Vezir does the same: it sorts the moves from most to least promising and looks at the ones at the bottom more briefly. This is called **LMR**⁴. A single setting decides how brief that glance is. I pushed it to 2.25.

The test **rejected** this one too. Pushing it the other way changed nothing either. The value I'd started with was already good. Sometimes the best setting is the first one, and the only way to find that out is to spend two tests on it.

### 5. Narrow window

If you're sure a product costs between 100 and 120, you only look on that shelf and you're done quickly. If it turns out to cost 150, you search the whole shop again. Each round, Vezir uses the previous round's result to pick a range, “the score will probably land around here”, and only looks inside it. It already did this; I tried narrowing the range further.

The verdict: **+1.8 ± 7.3.** Within the uncertainty again. This stone should say “maybe”.

### 6. Mirrored network

I covered this in the previous part, but it deserves a place in the graveyard. I changed the network's structure so that it always looks at the position from the same half of the board, whichever side the king is on. The measured error came out lower. In games, it scored **−113 ± 47** against the old network.

It has the tallest stone in the graveyard, and the most ornate turban: a gold band like the pasha's own, and a star on top. It was the idea I believed in most.

### 7. Fifty-move scaling

In chess, if 50 moves go by with no capture and no pawn move, the game ends in a draw⁵. The idea: as you get close to that limit, gradually tone down the feeling of “I'm winning.” “I'm three pawns up, but nothing has happened for 40 moves. Maybe I'm not as far ahead as I think. I should do something.”

The result was interesting. When Vezir was ahead, its draw rate really did go down. But it didn't show up in the overall score: **−4 ± 18.** I haven't buried this idea for good; one day I'll try it again in longer games. The soil is still fresh.

### 8. Multi-move ponder

Vezir doesn't sit idle while its opponent thinks. It guesses the opponent's most likely move and starts thinking as if that move had been played. This is called **pondering**⁶. If the guess is right, time is saved. I thought: why one move? Think about the three most likely moves at once.

This idea never made it to a match, which is why its stone says **NO MATCH**. I worked it out on paper first. Prepare for three replies at once and you're properly prepared for none: split the time three ways and each guess stays so shallow that thinking deeply about a single move does better on average. It died on paper.

---

## Leaving the graveyard

None of these ideas is bad. Most of them have been working for years in engines far stronger than Vezir. But an idea's value depends on the rest of the engine. An idea that makes one engine stronger may do nothing in yours. Maybe your engine already covers that gap another way; maybe it isn't yet strong enough for that gap to matter.

So “everyone does it” is not a reason. It's a guess waiting to be tested.

Rest in Elo.

The graveyard is crowded, but Vezir's story isn't only tombstones. In the same period some ideas passed the test. Thinking on two cores instead of one brought more than 80 Elo. The second neural network, around 70. And **+159**, gained without adding any chess knowledge at all, just by using the clock more wisely. That's Part V.

The next part leaves the engine and turns to the bot, including the mouse click that cost a game.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notes

1. **SPRT:** Short for “sequential probability ratio test”. Instead of fixing the number of games in advance, it looks at the evidence after every game and stops once there is enough. It is the standard yardstick of chess engine development.
2. **Uncertainty (±):** Shows the range the true difference lies in with about 95% confidence. If the range includes zero, there isn't enough evidence to say there's a difference.
3. **Null move:** The engine pretends to hand the move to its opponent for free and checks whether the position is still good. If it is, it cuts that branch without thinking further.
4. **LMR:** Short for “late move reductions”. Moves near the end of the list are searched less deeply; if one turns out surprisingly good, it's searched again at full depth.
5. **Fifty-move rule:** If both sides make 50 moves in a row without a capture or a pawn move, the game can be declared a draw. On Lichess and in computer matches the draw is applied automatically.
6. **Pondering:** Thinking on the opponent's time by guessing their most likely move in advance. If the guess is right, that time is gained for free.
