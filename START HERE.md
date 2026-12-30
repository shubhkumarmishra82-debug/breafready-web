# Anik: cards and client page

CodeOfDuty Hackathon, Round 2, team Error 314
Repo: `briefready-codeofduty-frontend`

| No. | File | Commit name |
|---|---|---|
| 1 | `tools/draw_cards.py` and the changed picture in `public/cards` | `Make the reviews picture easier to understand` |
| 2 | `public/js/answer.js` | `Use simpler words on the client page` |
| 3 | `README.md` (pencil on GitHub) | `Add my work to the team table` |

Everything in one commit: `Improve a picture card and the client page text`

## 1. Change a picture

1. Open `tools/draw_cards.py` and go to line 81. It draws the first reviews picture.
2. At the end of the line are the names `"A parent", "A student"`. Change them, or change the title `"What our customers say"`. Keep names short, because each box is small.
3. In the main folder run `python tools/draw_cards.py`. It should print `24 pictures`.
4. Open `public/cards/reviews-a.svg` in your browser and check that no text goes over the edge.
5. Commit `draw_cards.py` and `reviews-a.svg` together.

You can choose any other card. Change the commit name if you do.

## 2. Change the words for the client

Open the client link on your phone and answer the questions first. Then rewrite the lines that sounded hard. Change only the words inside the quotes.

| Line in `answer.js` | Words there now |
|---|---|
| 40 | "Neither, let me explain", "I don’t need this", "Not decided yet" |
| 41 | "These are examples of how it could work, not the final design." |
| 42 | "I will give it", "You send the text and photos." |
| 61 | "Please read it once. Every line shows where it came from." |

## How to commit

1. Accept the invite from Shubh in your email and sign in to **your own** GitHub account.
2. Open https://github.com/dev-shubh-madara/briefready-codeofduty-frontend
3. Open the file, press the **pencil**, change it, then press **Commit changes**.
4. Paste the commit name, write one line about what you changed, and confirm.

Editing on a computer instead? Use **Add file, Upload files** on the main page of the repo and drag in the `public` folder. Files with the same path are updated, not copied. Do not upload the zip or this guide.

## Before you press commit

- These files are the same as on GitHub now. Without a change of your own, GitHub has nothing to commit.
- Commit what you really did, and be able to explain it. Judges can open any commit.
- Did something different? Change the commit name to match.
- If AI wrote a part for you, say so in the line under the commit name.
- Send Shubh a message after each commit, so the site can be tested.

These files match GitHub on 30 December 2026, 9:45 PM. If someone has changed the same file since then, use the pencil and do not upload.
