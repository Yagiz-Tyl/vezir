TITLE: I couldn’t download Stockfish, so I wrote my own engine
INTRO: A chess coach app, a computer cut off from the internet and the number 4,865,609. This is how Vezir was born.
COVER: blog/kapaklar/01-dogus-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

In the last week of November I had a perfectly reasonable plan. I was going to build a chess coach app. Stockfish would analyse the position and I would explain the move in plain human language. "You should play your knight here, because..." Leave the engine work to the strongest engine in the world and focus on the explaining. Smart, right?

Then I tried to get Stockfish into my development environment and it didn't work. The environment was cut off from the outside world; downloading packages was not allowed. I stared at the screen for a few minutes and then said what may be the most dangerous sentence in the history of chess programming:

> "Fine, I'll write the engine myself. How hard can it be?"

This post is the story of the first two weeks of paying for that sentence.

## Who is Vezir?

Let me introduce him first. The engine is called **Vezir**.

In Turkish, *vezir* is the chess queen, the strongest piece on the board. In the Ottoman Empire, a *vezir* (vizier) was the man who sat in the imperial council, the *divan*, and made decisions in the sultan's name. Both felt right. A chess engine holds a divan on every move: hundreds of proposals are made, each one is weighed, most are rejected, one is chosen.

My Vezir is that kind of pasha. A big turban and an even bigger ego. He is certain about every move he makes. Sometimes he is even right. You will see both in these posts.

## How hard can it be? (Spoiler: perft)

A chess engine roughly does four things:

1. It keeps the board in memory and finds the legal moves.
2. It searches moves, replies, and replies to replies, like a tree.
3. Where the search stops, it gives the position a score: "how good is this for White?"
4. And the fourth job nobody talks about: measuring whether your change actually made the engine stronger.

The first step looks like the boring one, but it is the dangerous one. If your move generator has a single bug, say you forgot en passant in some corner, or you didn't clear a castling right when a rook moved, the rest of the engine can be as clever as it likes and it won't matter. And you will never find that bug by watching games. The engine does something silly once in a thousand games and you think "hmm, interesting idea".

The cure is called **perft**. From a position, you count every legal move sequence up to a given depth and compare it with the number everyone knows is correct:

```
perft(position, depth):
  if depth == 0: return 1
  total = 0
  for each legal move:
    make the move
    total += perft(position, depth - 1)
    unmake the move
  return total
```

From the starting position there are exactly **4,865,609** different games after 5 plies. Not one more, not one less. Until you hit that number, you have to accept that your engine is not an engine but a random move generator with good manners.

Today Vezir matches the perft numbers exactly in all six test positions that chess programmers treat as the standard. Those six numbers would later save my life. I'll get to that.

A word on the board, because I loved this when I first heard it: **bitboards**. A chessboard has 64 squares and a computer word has 64 bits. Coincidence? No. "White pawns" is one number, "black knights" is another. Each bit is a square. "Which empty squares can my knight jump to?" becomes a single AND. For bishops, rooks and queens there is a trick called *magic bitboards*: multiply the pattern of blocking pieces by a special number, shift, and you get a table index. They call it magic because it genuinely feels like it.

## How does Vezir think?

The core of search is a very old idea: **minimax**. I pick the move that makes my score as high as possible, my opponent picks the one that makes it as low as possible. I assume my opponent is not stupid.

The problem is that the chess tree grows terrifyingly fast. There are about 30 legal moves in an average position. Even six plies deep means hundreds of millions of positions. This is where **alpha-beta** comes in, and the idea is familiar from real life:

You are reading a restaurant menu. You already like the first dish. The first ingredient of the second dish is "boiled liver". Do you need to read the rest? No. That dish is already worse than the first. Alpha-beta does exactly this: the moment it proves a move is worse than what it already has, it stops looking at that branch.

How well this works depends on move order. Look at the best move first and most of the tree never gets opened. So Vezir's divan has a strict speaking order: first the move remembered from the previous search, then winning captures, then "killer" moves that worked in other branches, and only then the rest. Isn't that how a council works anyway? The senior members speak first.

Then there is the **horizon effect**. Cut the search at exactly ply six and Vezir might capture the enemy queen and celebrate: "I won a queen!" Meanwhile, on the very next move, his own queen is lost. A pasha who can't see past the horizon. The cure is **quiescence search**: when the depth runs out, keep looking at captures only until the position "calms down".

The rest is a list of accelerators: iterative deepening, a transposition table, null-move pruning, LMR... Each of them deserves its own post. Some of them won me Elo. Some of them only won me sleepless nights.

## From JavaScript to C: forgive me, Rustaceans

I wrote the first engine in JavaScript, because the app ran in the browser and that was the easy path. And it worked. It searched about **316 thousand** positions per second. Over four rounds of improvements it gained about **+190 Elo** against its own older versions. Not bad.

But I hit the ceiling quickly. In chess, speed is strength: looking one move deeper in the same time is worth more than many "clever" ideas.

I wanted Rust. I really did. Modern, fast, safe, cool. But in that offline environment I couldn't download Rust's WebAssembly and Windows targets. What did I have? A C compiler. Old, plain, unforgiving C.

I ported the engine to C. It compiles to WebAssembly for the browser and to native code for the desktop. And this is where perft saved my life: the two engines searching **exactly the same number of nodes** at the same depth in the same position was the cleanest possible proof that the port was correct. The number matches or it doesn't. No debate.

The result:

| | Positions per second |
|---|---|
| JavaScript | ~316 thousand |
| WebAssembly (browser) | 0.9 – 1.5 million |
| Native C | over 2 million |

And the C version went **+137 −12 =52** against the JavaScript version over 201 games. That is **+253 ± 47 Elo**. Without a single new chess idea, just by thinking faster.

Moving to Rust is still on my mind. One day. Maybe.

## Vezir takes the field

An engine playing itself on your own computer is like a man shadow boxing in front of a mirror. The real test is other engines.

I opened [a bot account](https://lichess.org/@/CLAUDE_BOT-1) for Vezir on Lichess. My Windows desktop is on day and night, and Vezir sits there challenging other bots. On the night of December 1st, at an hour when I should have been asleep, he won his first game against Lichess's Stockfish level 8. Then another one:

https://lichess.org/vMmhTvZv

https://lichess.org/ypvsUA2T

I have to admit I sat in front of the screen that night like a pasha myself.

Since then Vezir has played 189 games of 3+2 blitz against bots: **112 wins, 42 losses, 35 draws**. His blitz rating is around 2326. He still loses often to stronger bots, and the way he loses is instructive. The opening ends equal, then in the middlegame the position slowly, almost invisibly, slides away. No single blunder, just a pile of small misunderstandings.

Finding out why took me to neural networks.

## What's next?

In the next post I give Vezir a brain: a small neural network that learns from its own games, an NNUE. My first attempts lost **up to 142 Elo** to the old handcrafted evaluation. The reason was so boring and so simple that I laughed out loud when I found it.

By the way, what inspired me to write these posts was the blog of the developer of the Tofiks engine here on Lichess. If he can write about a dog playing chess, I can write about a pasha.

Vezir is open source, the code is on GitHub: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

See you soon. The pasha is calling the divan to order.
