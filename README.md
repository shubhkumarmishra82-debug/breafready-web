# BriefReady

Live site: https://briefready-tan-gamma.vercel.app

Turn a website idea into a clear brief.

A client describes the website they want in their own words. BriefReady marks what is **Confirmed**, **Unclear** or **Missing**, keeps their words as proof, and shows what to decide next. Open questions can be answered from one link on a phone, without an account. The finished brief gives the freelancer everything needed to plan and price the work.

Built by team Neural_X for the HackTheFuture hackathon. This repo has the website. The API is in [briefready-backend](https://github.com/dev-shubh-madara/briefready-backend).

## Pages

| Address | What it is |
| --- | --- |
| `/` | Short 3D front page, ends at the sign-in button |
| `/try` | Try it without an account |
| `/signup`, `/login` | Accounts |
| `/app` | Your projects |
| `/admin` | Every request and user, for the admin only |
| `/c/...` | The question page |

Everything is plain HTML, CSS and JavaScript in `public/`. There is no build step.

- `js/scene.js` draws the 3D points and the glass with WebGL
- `js/app.js` runs the project page, `js/admin.js` the admin page
- `css/base.css` holds the colours and buttons
- `kit/` is Shubh UI. Changes go in our own CSS, not there.

## Run it

Start the backend on port 8000, then:

```
python dev.py
```

Open http://127.0.0.1:3000

## Host it on Vercel

Import this repo with the preset "Other". Put your backend address in the `/api` line of `vercel.json`, and add the variable `PROXY_KEY` with the same text as on the backend. Vercel then passes `/api` on, so the browser only ever talks to one address.

## What we used

- [Shubh UI](https://github.com/dev-shubh-madara/shubh-ui), a glass kit Shubh made before this hackathon (MIT)
- The particle engine in `scene.js` is adapted from Shubh's [GMS portfolio](https://github.com/dev-shubh-madara/gms-portfolio), also made before it. The shapes and the glass inside the scene are new.
- Archivo and Source Sans 3 fonts (SIL Open Font License)

## Next: three improvements for Round 3

1. **Scope change check.** Paste a later message and see what is already agreed, what changes and what is new work, with the words from both messages and the extra hours.
2. **Approved versions.** A page where the brief is approved, locked with its date and downloaded as a PDF. Later edits make a new version and show what changed.
3. **Hindi and Hinglish from start to finish.** Read Devanagari and mixed messages, ask in the same language, and publish how often the labels are right.

## Who did what

Each member fills in their own row with what they really did.

| Member | Part | What I did myself |
| --- | --- | --- |
| Udit Kumar | Website pages and design | |
| Anik Kumar Mahanty | Question page | |
| Shubh Kumar Mishra | Connection to the API, hosting | |


