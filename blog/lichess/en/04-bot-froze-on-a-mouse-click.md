TITLE: My bot froze because of a mouse click
INTRO: However good the engine is, the world it runs in is part of the game too. What happened to my Lichess bot.
COVER: blog/kapaklar/04-dondu-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

Writing a chess engine is one thing. Releasing it into the world is another.

On its own, an engine is just a function: give it a position, get a move. Running it as a bot on Lichess is a completely different job. You connect to the server, accept or decline challenges, track the clock, reconnect when the connection drops, tell your opponent "good game". And all of that runs on a Windows desktop under my desk, day and night, while I sleep.

This post isn't about the engine. It's about that computer and that bot. Not the story of the pasha, but the story of what happens when the roof of his divan starts leaking.

## Dying without an error

One morning I looked at the bot log. The game was going perfectly normally. Move 31, move 32, all fine. Then the log just **stopped**. No error, no warning, no crash message. A half-written line and then nothing. On Lichess the game was over too: Vezir had **lost on time**.

The program hadn't crashed, because the window was still open. It was even running, because it was using CPU. But it wasn't writing anything and it wasn't sending any moves. As if someone had stopped time.

It took me embarrassingly long to find the cause. The Windows console has a feature called **QuickEdit**. The moment you click inside the window, the console switches into text selection mode. The word "Select" quietly appears in the window title. And from then on, every line the program tries to print is **put on hold**. The program wants to write a line, the console says "wait, the user is selecting something", and the program freezes right there. Until you press a key.

So someone (most likely me) had clicked somewhere in the bot window while looking at it and then gone back to something else. From that moment Vezir sat there holding his move, waiting for permission to say it, until his flag fell.

I added a few lines to the start script that turn QuickEdit off. Since then I can click on Vezir's window as much as I like.

Lesson: **however good the engine is, the environment it runs in is part of the system.** And logs speak not only when something happens, but also when something doesn't. A log that stops tells you as much as an error message.

## The vanishing "good game"

When a game ended, Vezir wrote a short message to his opponent: good game, here's my code, a link. A polite pasha.

Then I noticed the messages never showed up. The bot sends them, Lichess says "OK", but there is nothing in the chat. After a long search I learned that Lichess **silently deletes chat messages from bots that contain links.** Probably a very sensible rule against spam. But when it's silent, you start suspecting your own code.

The message no longer has a link: it just names the repository. The curious will find it.

## Two games at once

The bot's setting was simple: one game at a time, four threads. One day I saw two games being played at the same time in the log. Both were sharing the same processor, both were thinking with half a brain.

Here is what happened: when Vezir is idle, he challenges another bot. If the opponent doesn't answer within 30 seconds, Vezir looks for another opponent. But he **wasn't withdrawing** the first challenge. Meanwhile the second opponent accepts, the game starts, and then the first opponent wakes up and says "yes" to that old challenge. Result: two games, half a mind.

The fix was a single API call: actually cancelling the unanswered challenge. Sometimes the sneakiest bugs are the things you forgot to do.

## The pasha who dozed off when the tablebase said "draw"

When seven or fewer pieces are left on the board, Vezir stops thinking and asks Lichess's endgame tablebase. The tablebase is perfect: it knows the exact result of every position.

When the tablebase said "you're winning", this worked beautifully. When it said "draw", Vezir played the **first** move that kept the draw. Whichever one it was. The result: passive, textbook drawing moves that gave the opponent no trouble at all.

A position being a theoretical draw doesn't mean your opponent can hold it. Especially a bot low on the clock. Now, when the tablebase says draw, the engine chooses; only the losing moves are taken off the table. The pasha keeps his opponent busy even in a draw.

There was also the opposite case: the tablebase says "you win, mate in 60" but the fifty-move rule gets in the way. It turns out you have to pick the move that brings the mate without running into the fifty-move rule, not the fastest mate. That got fixed too.

## Small fixes, big embarrassments

And then there are the bugs you'd rather not tell anyone about. I'm telling you:

- Even with **mate in one** on the board, I left everything to the search. Now, if there is a mate in one, it gets played first, whatever the engine thinks. No debate.
- The search could still evaluate a position with two kings and a knight as "I'm a knight up". Insufficient material is now a draw in search.
- Repetition avoidance was added in tablebase positions. Drifting into a draw by threefold repetition in a won game is beneath a pasha.

## So far

After all of that was fixed: 189 games of 3+2 blitz, **112 wins, 42 losses, 35 draws.** Blitz rating around 2326. [You can challenge him](https://lichess.org/@/CLAUDE_BOT-1). Type `!eval` in the chat and he'll tell you how he sees the position; type `!engine` and he'll tell you who he is.

I went through his recent losses one by one and something caught my eye. In each of his last five losses, the critical mistake was made with **about two minutes** on Vezir's clock. So not in time trouble. With plenty of time, fast and wrong.

The pasha wasn't thinking when he needed to think. The next post is exactly about that: teaching Vezir to use his clock. The biggest Elo gain in this blog didn't come from a chess idea, it came from an hourglass.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
