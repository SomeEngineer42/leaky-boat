# After the first family game

- [ ] Play it on the real Board, then run `./play-log.py` and see where people got stuck.
- [ ] Adjust the numbers at the top of `game/game.js`.

# Before publishing

- [ ] **Record the 13 spoken lines with real people.** The game uses a computer voice for now.
- [ ] Get an OK from everyone whose voice is used. A published game is public, so decide first whether the kids' voices should be in it.
- [ ] Listen to every line on the Board, with the game's other sounds.
- [ ] Play a full family game with the recorded voices.

## How to record

1. Record each line as its own file, on a phone, in a quiet room. Leave a short pause before and after. Silence is trimmed and loudness evened out for you.
2. Name each file after the line, such as `setup.m4a`, and put it in `voice/family/`. Phone formats (m4a, mp3, wav, ogg) all work. That folder is committed with the game, so leave a recording out if you don't want it on GitHub.
3. Run `./make-voice.sh`. It uses your recordings and keeps the computer voice for any line you haven't done, so you can do a few at a time. It also lists what's left.
4. Run `./pack-for-board.sh`, then install the game again (see README).

To change what a line says, just say something different. Keep it short, because the game waits for one line to finish before the next.

| Done | File name | Say | When |
|---|---|---|---|
| [ ] | `setup` | Pick a robot or a spaceship, and put it on your spot! | Setup screen |
| [ ] | `which` | Which piece is that? Tap the picture. | A piece the game doesn't know |
| [ ] | `ready` | Everybody's ready! Press play. | All pieces are down |
| [ ] | `start` | Oh no, the boat is leaking! Cover the water! | The round begins |
| [ ] | `end` | We made it! What a trip! | The round is over |
| [ ] | `shape` | Find the patch with the same shape. | Levels 2 and 3: a hole with no patch in hand |
| [ ] | `bring` | Good! Now bring it to the hole. | First patch picked up |
| [ ] | `whale` | A whale is coming! Hold on to your hand! | The whale comes |
| [ ] | `held` | Everybody held on! Hooray! | Everyone held on |
| [ ] | `storm` | A storm! Rub the puddles away! | The storm begins |
| [ ] | `sun` | The sun is back. Keep sailing! | The storm is over |
| [ ] | `swim` | Splash! Everybody swim! Catch the fish! | The boat filled up with water |
| [ ] | `land` | Land! Rub the treasure chest open! | The island |
