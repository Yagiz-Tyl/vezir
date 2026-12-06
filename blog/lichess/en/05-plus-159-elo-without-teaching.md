TITLE: +159 Elo without teaching it anything
INTRO: I didn’t add a single piece of chess knowledge to Vezir. I just taught him to look at his clock. The biggest gain in this blog came from an hourglass.
COVER: blog/kapaklar/05-kum-saati-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

At the end of the last post I confessed something: in each of Vezir's last five losses on Lichess, the critical mistake was made with about two minutes on his clock. No time trouble. He had plenty of time to think, and he didn't.

There was something else. When games ended, Vezir always had time left on his clock. In the games he won and in the games he lost. As if he had somewhere to be afterwards.

For a chess engine, unused time is depth thrown in the bin. This post is the story of getting that time back.

## How long should you think about a move?

On every move the engine asks itself: "how much time should I spend on this one?" Two minutes left, a two-second increment, move 30. How many more moves will be played? You don't know. You guess.

Vezir's old rule was simple:

```
time = remaining / estimated_moves_left + 0.75 · increment − overhead
(but never more than 10% of the remaining time)
```

And the moment that time ran out, the search was **cut**. Right then. Like a knife.

Reasonable on paper. The problem was hidden in "right then".

## Half-finished thoughts

Chess engines think with **iterative deepening**. First they look 1 move deep, then 2, then 3, then 10, 15, 20. Each iteration takes roughly two to three times as long as the previous one. And every time an iteration finishes, you have a reliable "best move" in hand.

Now picture this: Vezir has 1 second for this move. He finishes depth 17 in 0.6 seconds. He starts depth 18. Depth 18 will probably take 1.5 seconds. The second runs out, the search is cut, and the 0.4 seconds of work done on depth 18 **goes in the bin**, because you can't trust the result of a half-finished iteration.

So on every move Vezir was starting work he couldn't finish, and then throwing it away. Every single move. And the time left on his clock at the end of the game was a safety margin that never got used.

## Two lines on the hourglass

The fix is two limits: a **soft** one and a **hard** one.

The **soft limit** says: "if this much time has passed when an iteration finishes, don't start a new one." Don't start what you can't finish. Play the best move you have so far.

The **hard limit** says: "never go past this, whatever happens." But the hard limit is much longer than the soft one. So an iteration that started just before the soft limit and is about to finish can comfortably finish.

Vezir's new plan:

```
soft = remaining / estimated_moves_left + 0.8 · increment − overhead
hard = at most 2.5 · soft, and never more than 25% of the remaining time
```

Picture two lines on the glass of an hourglass. When the sand passes the soft line, Vezir doesn't start anything new. The hard line is only there to cut an iteration that started and ran long.

The idea isn't mine. Strong engines like Radiance use their clocks almost to the last second this way. I just adapted it for Vezir.

## The match

The rule as always: nothing unmeasured goes into the engine.

I played the old and the new time management against each other on my Mac. The time control was deliberately short: **1 minute + 0.1 second increment.** The more time management matters, the more visible it is at short time controls. The test was an SPRT set up with the question "does this change gain 0 Elo or 10?", so I was hoping for a modest gain.

After 140 games the test stopped by itself:

| 1+0.1, 140 games | |
|---|---|
| New won | 76 |
| Old won | 16 |
| Draws | 48 |
| Elo difference | **+159 ± 49** |
| Verdict | **ACCEPTED** |

Not a single new chess idea. Same evaluation, same search, same neural network. Vezir only learned **not to start work he can't finish** and **not to abandon work he can finish**.

I checked one more thing, because the first thing an engine that uses its clock more aggressively does is lose on time. Losses on time: **zero.** The new version finishes games with about 1.9 seconds on the clock, the old one with 3.5. That 1.6-second difference turned into 159 Elo over 140 games.

## To be honest

1+0.1 is a very fast time control. The bot on Lichess plays 3+2; there every move gets much more time and the share of half-finished iterations is smaller. So the real gain on Lichess will most likely be less than 159. How much less, I'll find out from the bot's games and write about it here.

But the lesson doesn't depend on the time control: **sometimes the way to make an engine stronger isn't to teach it more, but to let it use what it already knows.**

## The series takes a break here

That's five plates: Vezir's birth, the scaling bug, the graveyard, the frozen bot and the hourglass. What's waiting on the table right now:

- **The third neural network.** 143 million positions of data are ready, a third of them endgames. Will that 76% zugzwang weakness get better?
- **Futility and SEE pruning.** Two techniques that strong engines have and Vezir doesn't. Will they go to the graveyard or to the divan?
- **Rust.** One day. Maybe.

Whichever finishes first gets the next plate. Win or lose.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
