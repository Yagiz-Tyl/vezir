TITLE: One mouse click, and my bot lost on time
INTRO: Vezir lost a game without making a single mistake; someone had clicked on its window. Plus three mishaps with the endgame tablebase.
COVER: blog/kapaklar/04-dondu-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

Writing a chess engine is one thing. Letting it loose in the world is another.

An engine has a simple job: give it a position, it gives you a move. Running it as a bot on Lichess is a different job altogether. It has to connect to the server, accept or decline challenges, keep track of the clock, reconnect if the connection drops, and say “good game” when it's over. And it has to do all of that on a Windows PC under my desk at home, day and night, while I'm asleep.

This part is about the program that runs Vezir on Lichess.

## Freezing without a single error

One morning I opened the bot's log file. The game looked perfectly normal. Move 31, move 32, all fine. Then the log just **stopped**. No error, no warning. A half-written line, and then nothing. On Lichess the game was over: Vezir had **lost on time**.

The program hadn't crashed; the window was still open. It was even running. But it wasn't writing anything and it wasn't sending any moves. As if someone had stopped time.

It took me embarrassingly long to find out why. The Windows **console**¹, the black text window programs print into, has a feature called **QuickEdit**. The moment you click inside the window, it switches to text selection mode and quietly adds the word “Select” to the start of its title. From then on, every line the program tries to write is held back. The program wants to write a line, the window says “wait, the user is selecting something”, and the program freezes right there. Until somebody presses a key.

So someone, most likely me, had clicked somewhere in the bot's window while looking at it, then gone off to do something else. And Vezir sat there, move ready, waiting for permission to play it, until its flag fell. That's the frozen pasha on the cover.

I added a few lines to the bot's startup script to switch the feature off. Since then I can click on that window as much as I like.

However good the engine is, the environment it runs in is part of the system. Logs speak not only when something happens but also when nothing does. A log that stops mid-line tells you as much as an error message.

## The vanishing “good game”

At the end of each game, Vezir would write its opponent a short message: good game, plus a link to its code.

Then I noticed the messages never appeared. The bot sent them, Lichess said “OK, got it”, but nothing showed up in the chat. After a long search I learned that Lichess **silently deletes** chat messages from bots that contain links. A sensible measure against spam. But because it's silent, you start by suspecting your own code.

The message no longer has a link, just the project's name. Anyone curious will find it.

## Two games at once

The bot's setting was clear: one game at a time. One day I saw in the logs that two games had been played simultaneously, both sharing the same computer, each with half a brain.

Here's what happened: when Vezir was idle, it sent a challenge to another bot, and if no answer came within 30 seconds, it looked for someone else. But it **didn't withdraw** the first challenge. Meanwhile the second bot accepted and a game started; then the first one woke up and said “yes” to the old challenge.

The fix was simple: actually cancel the unanswered challenge. Sometimes the sneakiest bugs are the things you forgot to do.

## Three tablebase mishaps

With seven pieces or fewer on the board, kings included, chess is a “solved” game. Every one of those positions has been worked out by computers and written into a huge table, the endgame tablebase². You've probably seen it on Lichess's analysis board, where the endgame table replaces the opening explorer once only a few pieces are left. Ask the table about a position and it gives you the exact answer: win, draw or loss. In the endgame, Vezir stops thinking and asks this table.

How can you make mistakes with a flawless source of truth? I found three ways.

### One: settling for a draw

In one game, Vezir went into the endgame about two pawns up by its own evaluation. Once the piece count dropped to what the table knows, it asked. The table said “draw”.

The table was right: if both sides play correctly, that position is a draw. But read the small print: *if both sides play correctly*. According to the table, many moves kept the draw. Vezir played the **first** one on the list. Then the first one again. Passive, textbook moves that never set the opponent a single problem. The game ended in a draw:

https://lichess.org/id4TBrbY

A position being drawn in theory doesn't mean the opponent can actually hold it, especially a bot in time trouble. Now, when the table says “draw”, the engine has the last word. The table only vetoes moves that would lose the draw; among the rest, Vezir picks the best by its own search, looking for moves that leave the opponent room to go wrong.

### Two: missing mate in one

Another time, Vezir had a mate in one. The table also tells you, for each move, how many moves are left until mate³. But for the mating move itself it left that number blank, and flagged the move as “mate” separately. Vezir's code didn't look at that flag. The move with the blank number dropped to the bottom of the ranking, so Vezir kept choosing a different move that said “mate in two”.

It shuffled its piece between two squares, back and forth, back and forth. When the same position appeared for the third time, the game was drawn⁴.

Missing a mate in one and returning to the same square three times. That's about as embarrassing as it gets for an engine. Now, if a mating move exists, it's played first, whatever the table says. And in tablebase positions, moves that return to an earlier position are avoided.

### Three: the win that slips away

This third one hasn't happened in a game yet; I spotted it while reading the code. But if it had, I would have drawn a won game while following the table to the letter. To me, this is the most important fix in this part.

The table can tell you two different distances. One is the **distance to mate**: “Play correctly and you mate in 30 moves.” The other is the **distance to zeroing**⁵: “Play correctly and within 6 moves you'll capture something or push a pawn.”

Who cares about the second one, you might ask. Why worry about captures when there's a mate?

Because chess has a **fifty-move rule**: if 50 moves go by in a row without a capture or a pawn move, the game is drawn. And the distance to mate knows nothing about that rule. The table can tell you “mate in 60”; if those 60 moves contain no capture and no pawn move, the game is drawn before the mate arrives.

I think of it like a satnav. It shows you the shortest route, but it doesn't know whether you have enough fuel. The fifty-move rule is the fuel tank; a capture or a pawn move is a stop at a petrol station. If the trip is short, you drive straight there. If it's long, you fill up first.

That's exactly what I taught Vezir: **if mate comes comfortably before the fifty-move counter runs out, play the shortest mate. If not, first take the path that resets the counter:** capture the piece, push the pawn, start the counter again, then carry on to mate. With a little margin, so it never comes down to the last move.

It's a small condition in the code. But Vezir can now convert a won endgame all the way, however long it takes. When the table says “you're winning”, that now really means “you will win”.

## One more small fix

And there's a fix you'd rather not tell anyone about. With just two kings and a knight left, Vezir used to cheer “I'm a knight up!” But you can't mate with a lone knight. Such positions now count straight away as draws.

## So far

Vezir has won more than half of its games on Lichess. [You can challenge it](https://lichess.org/@/CLAUDE_BOT-1). Type `!eval` in the chat during a game and it'll tell you how it sees the position; `!engine` and it'll tell you who it is.

I went through its recent losses one by one and noticed something. In each of its last five losses, the critical mistake was made with **about two minutes** left on Vezir's clock. No time trouble. Plenty of time, and it played fast and wrong.

The pasha wasn't thinking when he needed to. The next part is exactly about that: teaching Vezir to use its clock. My favourite gain in this series involved no chess at all: just an hourglass.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notes

1. **Console:** The plain black window where programs run and print text. Vezir's bot runs in one and writes everything it does there.
2. **Endgame tablebase:** A huge database with the exact result of every position with few pieces. The full seven-piece table is about 18 terabytes. Lichess offers it as a service anyone can query.
3. **Distance to mate:** How many moves until mate, if both sides play perfectly. Called DTM in tablebases. It isn't known for every position; when it isn't, the table only gives the distance to zeroing.
4. **Threefold repetition:** If the same position, with the same side to move and the same castling and en passant rights, appears three times, the game is a draw. Lichess applies this automatically.
5. **Distance to zeroing:** With perfect play, how many moves until a capture or pawn move resets the fifty-move counter. Called DTZ in tablebases.
