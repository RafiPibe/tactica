# tactica

An online card game you play in the browser: overlap your cards with everyone else's, cover your rivals' dots, and keep the most of yours showing.

**Play it at [tactica-play.vercel.app](https://tactica-play.vercel.app)**: create a lobby, send your friends the room code or invite link, or play solo against bots.

## How to play

### 1. Your hand

![The hand dock with the top card selected, the cards-left counter and the bottom card](public/how-to/1-hand.webp)

Your deck stays stacked. Each turn you can only play its **top** card or its **bottom** card. Tap a card to choose it.

### 2. Drag it onto a matching shape

![A card being dragged onto the table, snapped onto a matching shape, with the score change shown above](public/how-to/2-drag.webp)

Drag your card onto the table. When one of its shapes lines up with an uncovered shape of the same kind (square on square, rectangle on rectangle, triangle on triangle), it snaps in and shows how the scores would change. Let go to place it. Let go anywhere else and the card goes back to your hand.

### 3. Flip and turn

![The hand dock with the Flip button switched on and the top card mirrored](public/how-to/3-flip.png)

Every card has a mirrored back. Press <kbd>F</kbd> or tap **Flip** to use it, and press <kbd>R</kbd> to try another angle. If your card fits nowhere, you can put it down on any open space.

### 4. Cover their dots, keep yours

![The table mid-game next to the open scoreboard showing both players and their scores](public/how-to/4-score.webp)

Your score is every dot of your colour still showing. Placing a card over someone's dots takes those points away. Hover the scoreboard (or tap it on a phone) to see the full standings.

### 5. Most dots wins

![The results screen with the winner in a coloured circle and everyone's final score](public/how-to/5-win.webp)

The player with the lowest card value goes first. When everyone has played their whole deck, whoever has the most dots showing wins.

### Controls

| Key | Action |
| --- | --- |
| Drag a hand card | Place it on the table |
| <kbd>F</kbd> | Flip the card |
| <kbd>R</kbd> | Try another angle |
| <kbd>Tab</kbd> | Switch between top and bottom card |
| <kbd>Enter</kbd> | Place the previewed card |
| <kbd>Esc</kbd> | Cancel the preview |

## Run it locally

```bash
npm install
npm run dev
```

Without Supabase settings the game runs in offline mode: play against bots, or open a second tab and join with the room code. To play online, copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. [SUPABASE_SETUP.md](SUPABASE_SETUP.md) covers the backend setup.

```bash
npm test          # rules engine tests
npm run build     # type-check and production build
```

## How it's built

- **Frontend:** React, TypeScript, Vite and Tailwind CSS, hosted on Vercel.
- **Rules engine:** `supabase/functions/_shared/engine/`. The same code checks moves in the browser and on the server.
- **Backend:** Supabase. The `room-action` edge function is the only thing that changes game state, and players get live updates through Supabase Realtime. Each player's deck order stays hidden on the server, so you only ever see your own top and bottom cards.
