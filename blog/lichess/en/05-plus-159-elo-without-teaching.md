TITLE: +159 Elo without teaching it any chess
INTRO: I didn’t add a single piece of chess knowledge to Vezir. I just taught it to use its clock. The gain was many times what I’d hoped for.
COVER: blog/kapaklar/05-kum-saati-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

I ended the last part by noting that in all of Vezir's last five losses, the critical mistake came with two minutes still on its clock.

Going back over the games, something else caught my eye. When a game ended, Vezir always had time left on its clock. In the games it won and in the ones it lost. As if it had somewhere to be afterwards.

For a chess engine, unused time is thinking thrown away. This part is the story of getting that time back.

## How long should a move take?

On every move an engine asks itself: “How much time should I spend on this one?” Say there are two minutes on the clock, a two-second increment¹, and it's move 30. How many more moves will be played? Nobody knows. You estimate.

Vezir's old rule was simple. Divide the remaining time by the estimated number of moves left, add a share of the increment, and that's your budget. When the budget runs out, stop thinking. Right then, mid-thought.

Sensible enough. The problem was hidden in “right then”.

## Half-finished thoughts

Chess engines think in stages, a technique called iterative deepening². First they look one move ahead, then two, then three, getting deeper as they go. Each stage takes two to three times as long as the one before. And when a stage is finished, there's a reliable “best move” in hand.

Now picture this: Vezir has one second for this move. It finishes a stage in 0.6 seconds and starts the next one. The new stage will probably take 1.5 seconds. When that one second runs out, thinking is cut off. Vezir didn't use the result of an unfinished stage, so those 0.4 seconds never reached the move choice. They were **thrown away**.

So on almost every move, Vezir spent part of its time on work it couldn't finish, then threw that work away. And the time left on the clock at the end of the game was a safety margin that never got used.

## Two lines on the hourglass

The fix is two limits instead of one: a **soft** one and a **hard** one.

The **soft limit** says: “When a stage finishes and this much time has passed, don't start a new one.” Don't begin work you can't finish; play the best move you have.

The **hard limit** says: “Whatever happens, don't go past this.” But the hard limit is a good deal longer than the soft one, about two and a half times. That way a stage that started just before the soft limit can complete comfortably. And the hard limit can never exceed a quarter of the remaining time, so Vezir can't burn its whole clock on a single move.

Back to the example. Say the soft limit is 1 second and the hard limit 2.5 seconds. Vezir finishes a stage in 0.6 seconds. The soft limit hasn't passed yet, so it starts a new one. The new stage finishes at 2.1 seconds, and this time nothing is thrown away: Vezir plays its move having thought one stage deeper. Had that first stage finished at 1.1 seconds instead of 0.6, the soft limit would have passed; Vezir wouldn't start a new stage at all and would play straight away.

I also made the basic time budget per move a little more generous. There was no point hoarding time on the clock.

The hourglass on the cover has these two lines on its glass. Once the sand passes the soft line, Vezir doesn't start anything new. The hard line is there only to cut off a thought that started and ran too long.

Written down, it looks obvious. Seeing it took a pile of losses and that stubborn leftover time.

## The match

The rule, as always: nothing goes into the engine unmeasured.

On my laptop I played the old and new time management against each other. The time control was deliberately short: one minute per player, plus a 0.1-second increment. Time management shows its effect most in short games. I set up the test with modest expectations, hoping for a few Elo.

In Part III I wrote that small differences take thousands of games to measure. This difference was so large that 140 games were enough. The test stopped on its own and gave its verdict: **accepted**. The new version won more than half the games; the old one managed only about one in nine. The Elo difference: **+159**, with an uncertainty of ±49.

Same evaluation, same search, same neural network. Vezir simply got a slightly more generous time budget, and learned not to start work it can't finish and not to abandon work it can.

I checked one more thing separately, because the obvious risk of spending the clock more boldly is losing on time. Losses on time: **zero.** The new version finishes games with about 2 seconds on its clock, the old one with 3.5.

## Don't take the 159 too seriously

One-minute games are very fast. The bot on Lichess plays 3+2; each move gets much more time there, and the share of half-finished thoughts is smaller. Tests that stop early also tend to overstate the gain a little. So the real gain on Lichess will most likely be less than 159. I'll see how much less from the bot's games and write about it here.

In Part II I wrote that Vezir knew how to attack but not how to wait. As it turns out, its first lesson in patience came not from a chess idea, but from an hourglass.

## The series takes a break here

That makes five parts: Vezir's birth, the forgotten factor, the graveyard, the frozen bot and the hourglass. What's next on my desk:

- **The third neural network.** The data is ready, a third of it endgames. Will it finally fix Vezir's zugzwang problem?
- **New ways to prune the search tree.** A few techniques found in strong engines but not yet in Vezir. Will they go to the graveyard, or join the council?

Whichever one finishes first gets the next part. Meanwhile, [you can challenge Vezir](https://lichess.org/@/CLAUDE_BOT-1); maybe the next part's game will be yours.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notes

1. **Increment:** In some time controls, a fixed amount of time added to a player's clock after every move. “3+2” means 3 minutes plus 2 seconds per move.
2. **Iterative deepening:** The engine runs a shallow search first, then deeper and deeper ones. Whenever time runs out, the move from the last completed stage is ready.
