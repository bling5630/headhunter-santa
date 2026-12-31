# Headhunter Santa

A rude Santa who judges job ads: naughty or nice, with a roast and a better version.

Built for Fly.io Hack-mas 2026 (December 26, 2026 to January 1, 2027).

Status: live at https://santa-camhw.sprites.app on a public Fly.io Sprite, with the real AI (Claude Haiku through the Sprite's OpenRouter connector).

## Run it

You need Node 22 or newer. There are no packages to install.

```bash
npm start
```

Then open http://127.0.0.1:8765/ on the same computer. Stop it with Ctrl+C.
After changing a file, stop and start it again.

```bash
npm test
```

The tests use a pretend AI and a fake gateway. They cost nothing.

## How it works

- `server.js` serves `public/` and answers `POST /api/judge`.
- `lib/brain_pretend.js` gives free pretend answers from fixed rules. It is the default.
- `lib/brain_openrouter.js` asks the real AI. It works only inside a Fly Sprite, where the connector gateway holds the key.
- `lib/santa_agent.js` runs Santa's steps for one ad, at most three AI calls:
  1. He judges the ad and writes a better version.
  2. He reads his better version again and lists what he made up. The code keeps only parts it finds in that version, and itself finds gaps that hold an example.
  3. If something was made up, he writes the version once more without it. He is not shown the ad in this step, so he cannot bring anything in. The code then looks whether the made-up parts are gone.
- The page says how far he got: found nothing, took things out, still doubts some parts (they are listed), or had no time. If step 2 or 3 fails, the visitor still gets the answer from step 1. A nice ad and a text that is no ad need only step 1.
- One ad counts once for the limits, whatever the number of steps. Measured on 2026-12-29: three steps took about 6 seconds.
- `lib/check_answer.js` refuses an AI answer with a wrong score, a quote that is not in the ad, or a better ad with an invented number.
- Text that is not a job ad gets a score of 0 or 1 and no better ad. Only those two scores may be naughty without one.
- `lib/limits.js` allows 5 ads per visitor in 10 minutes, 300 a day in total and 3 at the same time.
- An ad can have up to 10,000 characters.
- On Santa's list, the ornament shows an ad's verdict again and the snowman deletes that row. Rows saved before 2026-12-27 have no saved ad, so they get only the snowman.

## Evals

`npm test` never calls the AI. The evals do: they show made-up ads to the real AI and grade the answers with plain code.

- `evals/title_cases.js`: ads whose title and text describe different jobs, plus ads where the title is fine.
- `evals/rule_cases.js`: ads for the eight rules on the "How Santa judges" screen.
- `evals/voice_cases.js`: how Santa speaks to the visitor (no names, no "last visitor").
- `evals/grade.js`: the grader. Its own tests are in `test/title_fit.test.js`.
- `evals/run.mjs`: the runner. It works only inside the Sprite and costs a few AI calls per case.

```sh
fly sprites exec -o hackmas -s santa -- sh -c 'rm -rf /tmp/santa_eval && mkdir -p /tmp/santa_eval'
fly sprites file push -o hackmas -s santa -r ./lib ./evals ./package.json /tmp/santa_eval/
fly sprites exec -o hackmas -s santa --timeout 175s -- sh -c 'cd /tmp/santa_eval && node evals/run.mjs 3'
```

## Settings

| Name | Default | On the Sprite | Meaning |
| --- | --- | --- | --- |
| `SANTA_BRAIN` | `pretend` | `openrouter` | `pretend` or `openrouter` |
| `SANTA_MODEL` | `anthropic/claude-haiku-5.5` | default | The model for OpenRouter |
| `SANTA_HOST` | `127.0.0.1` | `0.0.0.0` | Where to listen |
| `SANTA_PORT` | `8765` | `8080` | Port |
| `SANTA_ORIGIN` | this computer | `https://<your-sprite>.sprites.app` | The one https address the page is opened from, needed when `SANTA_HOST` is changed |
| `SANTA_DATA_DIR` | `data` | default | Folder for the daily count |
| `SANTA_VISITOR_HEADER` | empty | `fly-client-ip` | Proxy header with the visitor's address. Set it only after proving that visitors cannot fake it |

## Update the Sprite

Pushing to GitHub does not change the Sprite. Run this in the project folder, with your own organization and Sprite name:

```bash
fly sprites file push -o <org> -s <sprite> -r ./server.js ./package.json ./lib ./public /home/sprite/headhunter_santa/
fly sprites services restart -o <org> -s <sprite> http
```

The Sprite's `http` service runs `node server.js` in that folder with the settings above.

## Git email

`.claude/settings.json` sets this repository's git name and email to the GitHub no-reply address at the start of every Claude Code session, so commits never carry a private address. The first time on a new computer, Claude Code asks you to trust the project's hooks. Without Claude Code, run the same `git config` command from that file once.

## Safety

- No real candidate or client data in this repository.
- No API keys in this repository. Keys are held by Sprites connectors.
- The server stores no ads and logs only status codes and times. The daily count is the only file it writes.
- Santa's list stays in the visitor's browser: ad titles, scores, short notes, and each ad with Santa's answer so the ornament can show it again. When a visitor tries the same ad again, only the title and score of the earlier try are sent with it.
- With the real AI on, ads go to OpenRouter and to Anthropic. The page says so and asks visitors not to paste personal data.

## Change log

- 2026-12-30: The small helper links ("Start again", "Show the whole ad", "Read it all", "See a filled-in sample") are iced gingerbread buttons, and the label that says who wrote an answer is a gift tag. Two new drawings: `public/img/gingerbread.svg` and `public/img/star_cookie.svg`.
- 2026-12-30: Santa is told not to open his roasts with "Ho ho", "Well, well" or "Nice try", and not to close on stock advice. The grader flags these phrases in every eval case. Measured: 88 of 90 runs passed (one "Ho ho", one run without an answer).
- 2026-12-30: Polish after a second walk through the live site: the waiting counter is readable, the privacy note says exactly what is sent, a folded verdict says how many marked parts are hidden and a click on a reason shows its words in the ad, all labels in a better version are bold, and the link preview picture is new.
- 2026-12-30: From visitor feedback on long ads: the candy cane sits right under "Santa is reading…", a long ad is folded to its first lines on the waiting and verdict screens, the buttons under a long better version stay at the bottom edge of the window, and a "Clear the box" link empties the box.
- 2026-12-30: "Last time" now compares only tries of the same ad (same title, or the better version the visitor is filling in); an unrelated earlier ad is no longer sent to the AI. Santa no longer calls the visitor by a job title or repeats a person's name from the text. The two samples have a "Next steps" line. New eval cases in `evals/voice_cases.js`; 72 of 72 runs passed.
- 2026-12-30: Flow fixes after a walk through the live site: the browser's Back and Forward buttons move between screens, the better ad has "Back to the verdict", filling the gaps is explained and unfilled gaps get one warning before sending, a problem screen keeps the ad, "Clear the list" takes two clicks, and the box starts empty.
- 2026-12-30: The two-column page sizes itself to the window (74% to 135%, by window height and width, with the CSS `zoom` property; a browser without it stays at 100%). The string of lights on the job ad window no longer lets the page scroll sideways.
- 2026-12-30: Less scrolling: the opening page fits one screen (shorter ad box, the privacy note folded to one line that opens on a click), Santa stays in view beside a long window, a new screen starts at its top, and the fireplace follows the content with no fixed gap.
- 2026-12-30: Design: the privacy note is a gift tag ("The elves' small print"), the heading and the four links on the opening page have Santa's style, the job ad window has the header's string of lights, and the wall by the fireplace has stockings, a wreath and a note from Santa. The privacy note says the same as before.
- 2026-12-30: New screen "How Santa judges": his eight rules and the pages they come from. The list of rules and sources is in `public/app.js`.
- 2026-12-30: Santa's prompt now scores with eight rules, and a better version ends with a "Next steps:" line: the ad's own hiring steps, or a gap that asks for them. Measured with the evals: 66 of 66 runs passed.
- 2026-12-30: A reason is now dropped, and the answer kept, when it quotes words the ad does not have, more than one line, or more than 200 characters; more than five reasons are cut to the first five. Before, each of these threw the whole answer away.
- 2026-12-30: Santa now decides first whether the title of an ad names the job its text describes (new `title_fits` field in the AI's answer, not sent to the page). If it does not, the score is at most 4 and the better version gets a title that fits. Measured with the new evals: 7 of 12 runs passed before, 31 of 31 after.
- 2026-12-30: The buttons on Santa's list have the words "View" and "Delete" under them.
- 2026-12-30: The page has link preview tags and a preview picture (`public/img/link_preview.png`), and the server now serves `.png` files. The page on the Sprite is public.
- 2026-12-29: Every screen except the first has a "Start again" button that goes back to the first one.
- 2026-12-29: Santa now reads his own better version again and takes out what he made up (`lib/santa_agent.js`). The answer of `POST /api/judge` has a new `check` field next to `mode` and `answer`.
- 2026-12-28: Text that is not a job ad now gets Santa's verdict. Before, the server refused his answer because it had no better ad.
- 2026-12-27: Santa's list got an ornament button (show the verdict again) and a snowman button (delete the row). The list now also keeps each ad and Santa's answer in the browser.

## Licence

MIT. See [LICENSE](LICENSE).
