TITLE: I couldn’t download Stockfish, so I wrote my own engine
INTRO: I wanted a chess coach app powered by Stockfish. I couldn’t install Stockfish. So I wrote my own engine, and within two weeks it was beating bots on Lichess.
COVER: blog/kapaklar/01-dogus-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

In the last week of November I had a simple plan: a chess coach app. Stockfish would analyse the position, and I would explain the move it found in plain language. “Play your knight here, because...” The strongest engine in the world would do the thinking; I'd do the explaining.

Then I tried to install Stockfish and couldn't. My development environment had no internet access for security reasons: no downloads, no packages. I had two options: drop the project, or write the engine myself.

I chose the second. This series is the story of that decision, and this first part covers its first two weeks.

## Vezir

The engine is called **Vezir**, Turkish for vizier.

In chess, the *vezir* is the queen, the strongest piece on the board. In the Ottoman Empire, a vizier sat in the *divan*, the imperial council, and made decisions on behalf of the state. Both fit a chess engine. Before every move, an engine holds a small council of its own: dozens of candidate moves come to the table, each one is weighed, and one is chosen.

The Vezir Pasha on the covers is that kind of figure: a tall ceremonial turban, a fur-collared kaftan, a decree in his hands. He takes his decisions very seriously. They aren't always right, as you'll see. I think of this series as his notebook, so I called it *The Divan Notebook*.

## What is an engine made of?

Roughly speaking, a chess engine does four things:

1. It keeps the board in memory and finds the legal moves in every position.
2. It searches moves, replies and replies to replies, opening them up like the branches of a tree.
3. Where the search stops, it gives the position a score: “How good is this for White?”
4. And the one most write-ups skip: it measures whether a change actually made the engine stronger.

## First, the numbers have to match

The first step looks like the most boring one, but it is the most dangerous. If the move generator has a single bug, say en passant is mishandled in one rare case, or castling rights aren't cleared when a rook moves, nothing else in the engine matters. Worse, bugs like these don't show up when you watch games. They show up once in a thousand games, if that.

There is a test for this called **perft**¹. From a given position, you count every legal sequence of moves up to a fixed depth and compare the total with the known correct number. Five half-moves² from the starting position there are exactly **4,865,609** different games. One more or one less, and the move generator has a bug.

Vezir matches these numbers exactly on all six standard test positions that chess programmers use. Those numbers would come to my rescue a few days later.

## How Vezir thinks

The search rests on an old idea: I pick the move that pushes my score as high as possible, and my opponent picks the one that pushes it as low as possible. In other words, I assume my opponent always finds the best reply.

The problem is that the chess tree grows very fast. An average position has around 30 legal moves; even six half-moves deep means hundreds of millions of positions. This is where **alpha-beta**³ comes in, and every chess player already knows the idea. When you're considering a move and you find one strong reply that refutes it, you don't check the opponent's other replies. That move is already out. Alpha-beta stops looking at a branch the moment it proves the move is worse than an option it already has.

How much this helps depends on the order in which moves are examined. Look at the best move first and most of the tree never has to be opened. That's why Vezir's council has a strict speaking order: first the move remembered from the previous search, then profitable captures, then moves that worked in other branches, and only then everything else.

Then there's the **horizon effect**. Stop the search at exactly the sixth half-move and the engine may happily take the opponent's queen, not seeing that its own queen falls on the very next move. The cure is to keep going when the depth runs out, looking only at captures, until the position calms down.

## From JavaScript to C

I wrote the first engine in JavaScript, because the app ran in the browser. It worked, and over a few rounds of improvements it got clearly stronger than its own earlier versions. But it hit its limit quickly: it could look at roughly 300,000 positions per second. In chess, speed is strength. Seeing one move deeper in the same time is worth more than many “clever” ideas.

I actually wanted to use Rust, but I couldn't fetch the Rust toolchain into that closed environment. I did have a C compiler. So I rewrote the engine in C. The same code now runs both in the browser and on the desktop.

I also changed how the board is stored and switched to **bitboards**⁴. A chessboard has 64 squares, and a modern computer works with numbers 64 bits at a time. One number per piece type, one bit per square. Questions like “which empty squares can my knight reach?” are then answered in a single operation. The grid on the cover is one such number: every square occupied in the starting position. In the computer's notation it's 0xFFFF00000000FFFF.

How did I know the rewrite was correct? Numbers again. The C version gave those six perft counts exactly, and on 8,946 different positions both engines calculated exactly the same score. A number either matches or it doesn't.

The C version looks at about a million positions per second in the browser and more than two million on the desktop. Against the JavaScript version it came out roughly **250 Elo**⁵ stronger. Same chess knowledge; it just thought faster.

## Vezir takes the field

Playing your own older versions measures progress. The real test is other engines.

I opened [a bot account](https://lichess.org/@/CLAUDE_BOT-1) for Vezir on Lichess. My Windows PC at home runs day and night, and Vezir plays other bots there. On the night of December 1st it beat Stockfish level 8, the strongest of Lichess's built-in computer opponents, for the first time. Then it did it again:

https://lichess.org/vMmhTvZv

https://lichess.org/ypvsUA2T

Since then it has played 189 games of 3+2 blitz⁶, won more than half of them, and its blitz rating is above 2300. It still loses to strong bots, and the way it loses is instructive: the opening ends level, then in the middlegame the position slowly gets worse. No single big blunder, just many small misjudgements.

Looking for the reason led me to neural networks. In the next part, I give Vezir an evaluation that learns from its own games. My first attempts lost badly to the old method, and when I found out why, I couldn't stop laughing.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notes

1. **Perft:** Short for “performance test”. It checks that move generation is correct purely by counting, without playing a single game.
2. **Half-move:** One side's move. White's move and Black's reply together make two half-moves.
3. **Alpha-beta:** A search method that cuts off branches once they are proven unable to change the result. Examined in the right order, it lets the engine search much deeper in the same time.
4. **Bitboard:** A way of storing the board as 64-bit numbers. “White pawns” is one number; if a bit is 1, there is a white pawn on that square.
5. **Elo:** The rating that measures relative strength in chess. Between two players 100 Elo apart, the stronger one scores about 64% of the points.
6. **3+2:** A time control where each player gets 3 minutes and 2 seconds are added to the clock after every move.
