TITLE: Why was my neural network losing?
INTRO: I gave Vezir a brain, and the brain lost up to 142 Elo to the old handcrafted evaluation. The culprit was a single number: 2.6.
COVER: blog/kapaklar/02-terazi-en.jpg
TOPICS: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ paste everything below into the body

In the last post I told the story of how Vezir was born. He was fast, his perft numbers matched, he had beaten Stockfish level 8 on Lichess. But against strong bots the same thing kept happening: the opening ended equal, and then the position slowly, quietly went bad.

There was no blunder. There was a pile of small misunderstandings. And all of them came from the same place: the part where Vezir looks at a position and decides "is this good or bad?" In other words, the **evaluation**.

## A handcrafted pasha

Until then Vezir's evaluation was handcrafted. Think of it as a list of rules inside a pasha's head:

- A pawn is 100 points, knights and bishops about 320, a rook 500, a queen 900.
- A knight on the rim is bad, in the centre it is good.
- A rook is happy on an open file.
- The king should be castled in the middlegame and march to the centre in the endgame.
- Doubled pawns are bad, passed pawns are good, and dozens more.

Instead of tuning the weights of these rules by hand, there is a method called **Texel tuning**. The idea is lovely: take a million positions and know who won each game. Then adjust the weights so that whenever the evaluation says "White is better", White actually tends to have won. Over a million positions, 83 parameters changed and the error went from 0.08230 to 0.08148. A small but honest improvement.

But however long the list of rules gets, it hits a wall. In chess, the answer to "why?" rarely fits into a rule.

## A brain that learns from its own games

Nearly every strong engine today evaluates positions with a small neural network. It is called **NNUE**: an efficiently updatable neural network.

The "efficiently updatable" part is the secret. A move only moves one or two pieces. So instead of computing the first layer from scratch every time, you subtract the contribution of the pieces that moved and add the new one. Vezir compared this against a full recomputation on 23,077 positions and got exactly the same answer every time. That became my second sacred count after perft.

Vezir's network is small:

- 768 inputs per side: 12 piece types × 64 squares.
- They feed into a 256-neuron "accumulator".
- The two sides' accumulators are put side by side, pass through a simple activation and collapse into a single number: the score.

The weights are stored as 16-bit integers and computed with WebAssembly SIMD in the browser.

So what does the network learn from? I didn't want to use anyone else's data. Vezir played against himself. 5,000 nodes per move, each game starting with 8 or 9 random opening moves so the games don't copy each other. Quiet positions were filtered out and each one was labelled with the engine's score and the game result. 4.3 million positions for the first network. I wrote the trainer myself, in C as well.

I trained it. The loss went down. The graphs were beautiful. I plugged the network into the engine and played it against the old handcrafted evaluation.

It lost.

I trained it a few more times with different settings. It lost every time: **−70 Elo** at best, **−142 Elo** at worst.

## When something should win but loses

I'll admit I argued with myself a bit here. Every strong engine in the world had switched to NNUE and gained a lot of Elo. Mine was losing to a list of handwritten rules. I questioned everything: is the network too small? Too little data? Wrong learning rate? Does it need mirror symmetry?

The answer was none of those. The answer was much more boring.

When you train a network you give it a target: "predict this number for this position". My target was a blend of two things:

```
target = λ · sigmoid(engine_score / 400) + (1 − λ) · game_result
```

I was mixing the engine's score with the game result. Reasonable on paper. The problem: my handcrafted evaluation's scores did not live on the `sigmoid(score / 400)` scale. I had already found the scaling constant during Texel tuning. It was called K and its value was **2.6**. The right conversion was `sigmoid(2.6 · score / 400)`.

So I was handing the network two weights measured on two different scales, adding them together and saying "learn this". Kilograms in one pan of the scale, pounds in the other. The network did its best and learned a world somewhere in between that resembled neither.

The fix was one line. I made the target consistent and adjusted the scale at inference to match (400 / 2.6 ≈ 154). Same data, same network, same trainer:

> From −142 Elo to **+115 ± 55 Elo**.

A longer overnight test confirmed it: **+105.7 ± 39.1** over 210 games. I laughed out loud when I found it. The thing I had been agonising over as "network architecture" was a scaling constant.

The lesson from this became the rule for everything I did afterwards: **when something should obviously win but loses, check the units, scales and signs first.** The problem is almost never in the cool part. It is always in the boring plumbing.

## Lower loss, weaker engine

There was one more lesson, and that one almost fooled me.

In the next experiment I gave the network mirror symmetry. The idea: flipping the board left to right doesn't change chess (castling aside, but that's another story), so let the network know that from the start. The new network had **lower loss** on the validation data. On paper it was better.

In games it lost **−113 ± 47 Elo** to the plain network.

With that amount of data, the network had drifted into memorising. A loss curve is a hint, not a verdict. Games give the verdict. This idea now rests in the graveyard that is the topic of the next post.

## The second network and beyond

What came next was less dramatic and more fun. My Windows desktop kept generating data at night with Vezir playing himself. The second network was trained on 8.02 million positions, validation loss went from 0.01414 to 0.00826, and it was accepted against the first network in a sequential test (SPRT) with **+68 ± 29 Elo** over 317 games. The bot on Lichess plays with this network now.

To see where the network is weak, I picked 5,000 puzzles from Lichess's open puzzle database and gave Vezir 100 thousand nodes on each. The second network solved 93.5% of them. Nearly flawless on mates and forks. But 76% on zugzwang, around 78% in queen endgames. So Vezir knows how to attack but not how to wait, how to recognise the moments where "doing nothing is the best move". A flaw worthy of a pasha.

That's why the data for the third network is already collected: more than 143 million positions, more than a third of them endgame positions with ten pieces or fewer. Net 3 will be trained and, like everything else, measured in games first. If it wins, you'll see it here. If it loses, you'll see that too, because:

## What's next?

The next post is my favourite in this blog: the graveyard of ideas that didn't work. Techniques that look great on paper and win Elo in strong engines, but came out zero or negative in mine. Each with its own turbaned tombstone.

Vezir is open source: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
