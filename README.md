# Chase It

A tactical cricket draft, lineup strategy, and live scoreboard simulation game spanning **2006–present**.

> **build by "vihS"[::-1]**

## Key Features
- **4 Formats:** `T20`, `ODI`, `TEST` (5-day, 4-innings with pitch wear & draws), and `IPL` (12-man squad with Impact Sub & strict max 4 overseas).
- **138 Players Across 9 Nations (10+ Per Country):** Active `Current Form` + `All-Time (2006–present)` legends (incl. Sachin, Sehwag, Dravid, Ganguly, Zaheer, Kumble, Muralitharan, Ponting, Gilchrist, Kallis, Sangakkara & uncapped Indian stars).
- **Auto-Scrolling Country Reel Draft:** Scroll countries automatically and pick from 10–15 players per nation. Even once IPL hits 4/4 overseas, the reel keeps scrolling and lands on **India**.
- **Credits System & Drag-and-Drop Lineup:** `120 Cr` team budget with instant remove & refund, plus drag-and-drop batting order arrangement (`#1–11`, `IMP` / `SUB`).
- **10 Authentic Indian Stadiums:** Wankhede, Chepauk, Eden Gardens, Chinnaswamy, Narendra Modi Stadium, Hyderabad, Jaipur, New Delhi, Lucknow & Mohali.
- **15 IPL Franchises (IPL Mode Only):** 10 active + 5 classic/removed (`DCH`, `KTK`, `PWI`, `RPS`, `GL`). `T20 / ODI / TEST` use custom team names.
- **Free-Pick 10-Team Room Tournament:** Free team selection/switching (no FIFO), host kick, **Confirm Teams** lock gate, **14 matches per team (70 league matches)**, no pools, Final Trophy ceremony.
- **Live Scoreboard Broadcast:** `4X / 8X / 16X / Skip / Next Match`, auto-advance, live player-by-player batting & bowling cards, full match scorecards, and live Top 10 **Stats Corner** from Match #1.
- **3D Human Jersey Mascots (Three.js):** Human cricketers wearing each franchise's jersey & cap performing unique win/lose emotes.
- **AI Analyst, Gemini API Grader & What-If Lab:** 140-run Monte Carlo counterfactual simulations + optional browser-side Gemini API verdict.
- **Mobile & PWA Ready:** Installable manifest, custom cricket-ball icon, responsive layouts, and LAN access (`npm run dev -- --host`).

## Local Setup
```bash
npm install
npm run dev -- --host
```

### Optional Gemini API Key
Create a `.env.local` file (never commit it):
```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```

## Production Build
```bash
npm run build
```
