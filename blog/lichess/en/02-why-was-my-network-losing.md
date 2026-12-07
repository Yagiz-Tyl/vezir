TITLE: Kilograms in one pan, pounds in the other: why my neural network kept losing
INTRO: I gave Vezir an evaluation that learns from its own games. It lost to the old handcrafted rules. The culprit was a single forgotten number: 2.6.
COVER: blog/kapaklar/02-terazi-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

In the last part, I described how Vezir was born. It was fast, its perft numbers matched, and it had beaten Stockfish level 8 on Lichess. But against strong bots the same thing kept happening: the opening ended level, then the position slowly and quietly got worse.

There was no single big mistake, just a lot of small misjudgements. They all came from the same place: the part of Vezir that looks at a position and decides “is this good or bad?” That part is called the **evaluation**.

## Handcrafted rules

Until then, Vezir's evaluation was handcrafted. Think of it as a list of rules in a pasha's head:

- A pawn is worth 1, a knight or bishop a bit over 3, a rook 5, a queen 9.
- A knight on the rim is dim.
- A rook is happy on an open file.
- The king should hide in the middlegame and march to the centre in the endgame.
- Doubled pawns are bad, passed pawns are good. And dozens more.

I didn't tune the weights of these rules by hand; I let the computer do it¹. You take a million positions from games whose results you know. Then you adjust the weights so that when the evaluation says “White is better”, White did in fact mostly win. The tuning lowered the error a little.

But however long the list gets, it hits a ceiling. In chess the answer to “why is this position good?” rarely fits into a single rule.

## A brain that learns from its own games

Today almost every strong engine evaluates positions with a small neural network. These networks are called **NNUE**².

The trick is speed. A move changes only one or two pieces on the board. The network's expensive first layer isn't recomputed from scratch each time; only the contribution of the pieces that moved is subtracted and the new one added. The running sum where this is kept is called the **accumulator**³. I checked it on thousands of positions: the shortcut and a full recomputation agreed to the last digit.

Vezir's network is small. The input is the board itself: which piece stands on which square. In the middle there's a 256-neuron layer that looks at the position from each side's point of view separately. At the output, a single number: the score of the position.

What would it learn from? I didn't want to use anyone else's data. Vezir played thousands of games against itself. Each game began with a few random moves so the games wouldn't be copies of each other. Those games produced millions of positions, each labelled with the engine's score at the time and the final result of the game. I wrote the training program myself as well.

I trained it. The training error went down, the charts looked lovely. I plugged the network into the engine and played it against the old handcrafted evaluation.

It lost.

I trained it again several times with different settings. It lost every time: at best 70 Elo behind, at worst **142 Elo** behind.

## When it should win and doesn't

This is where I started arguing with myself. This method had carried every strong engine forward, and mine was losing to a list of rules. I questioned everything I could think of. Is the network too small? Too little data? Is the training set up wrong?

None of the above. The answer was far more boring.

When you train a network, you give it a target: “for this position, predict this number.” My target was a mix of two things: the score the engine gave the position, and the actual result of the game. I first turned the score into a winning chance, then blended it with the result.

The problem was in that conversion. When Vezir said “I'm a pawn up”, in real games that meant about a 66% chance of winning. My formula said 56% for the same position. I had actually found the number that closes that gap earlier, while tuning the weights: **2.6**. I had simply forgotten to use it when preparing the network's target.

So I was handing the network two numbers, one weighed in kilograms and the other in pounds, and asking it to learn the average. The network did its best and learned something in between that matched neither.

The fix was that one number, in two places. Same data, same network, same training program, and the result:

> From 70–142 Elo behind to **115 Elo ahead**.

When I found the bug, I laughed out loud. A longer match confirmed the fix. All that soul-searching about the network's design, and it was a forgotten factor.

The scale on the cover shows that moment: the neural network in one pan, the handcrafted rules in the other. Look at what's stamped on the little brass weight in the network's pan.

Since then I've had one more rule: when something should clearly win but loses, I check the units, the scales and the signs first. The problem usually isn't in the exciting part. It's in the plumbing.

## Lower error, weaker engine

One more thing nearly fooled me.

Next I changed the network's structure: when the king was on the right half of the board, the network mirrored the board and always looked at it from the left half. That way it wouldn't have to learn the same thing twice. The new network's measured error came out lower.

In games it lost by **113 Elo** to the old network.

The likely cause was too little data. The positions I measured the error on came from the same games as the training positions, so that lower error painted a rosier picture than reality. A training chart gives you a hint; games give you the verdict. That idea now lies in the next part's graveyard.

## The second network and beyond

What came next was less dramatic and more fun. My Windows PC kept playing Vezir against itself at night to generate data. The second network was trained on about twice as much data and beat the first by around 70 Elo. The bot on Lichess plays with this network today.

To see where the network was weak, I picked 5,000 puzzles from Lichess's public puzzle database and had Vezir solve them. It solved 93% of them. Nearly flawless on mates and forks. But noticeably weaker in zugzwang⁴ positions and queen endgames. Vezir knows how to attack; it doesn't yet know how to wait, or when doing nothing is the best move.

The data for the third network is already collected: more than 140 million positions, a third of them endgames with ten pieces or fewer. It will be trained and, like everything else, measured in a match first. Whatever the result, you'll read about it here.

## What's next?

The next part is the graveyard of ideas that didn't work: eight ideas that look wonderful in theory and, once put to the test, gained Vezir nothing.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notes

1. **Automatic tuning:** Letting the computer adjust an evaluation's weights so they agree as well as possible with real game results.
2. **NNUE:** The small, fast neural network chess engines use to evaluate positions. The name stands for “efficiently updatable neural network”.
3. **Accumulator:** The intermediate result of the network's first layer, carried from move to move. When a piece moves, only that piece's contribution is updated instead of recomputing everything.
4. **Zugzwang:** A position where it's your turn and every move makes things worse. The kind of position that makes you wish you could pass.
