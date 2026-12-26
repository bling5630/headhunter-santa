# Headhunter Santa

A rude Santa who judges job ads: naughty or nice, with a roast and a better version.

Built for Fly.io Hack-mas 2026 (December 26, 2026 to January 1, 2027).

Status: the page and its server run on a private computer with a pretend AI.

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
- `lib/check_answer.js` refuses an AI answer with a wrong score, a quote that is not in the ad, or an invented number.
- `lib/limits.js` allows 5 ads per visitor in 10 minutes, 300 a day in total and 3 at the same time.

## Settings

| Name | Default | Meaning |
| --- | --- | --- |
| `SANTA_BRAIN` | `pretend` | `pretend` or `openrouter` |
| `SANTA_MODEL` | `anthropic/claude-haiku-5.5` | The model for OpenRouter |
| `SANTA_HOST` | `127.0.0.1` | Where to listen |
| `SANTA_PORT` | `8765` | Port |
| `SANTA_ORIGIN` | this computer | Public https address, needed when `SANTA_HOST` is changed |
| `SANTA_DATA_DIR` | `data` | Folder for the daily count |
| `SANTA_VISITOR_HEADER` | empty | Proxy header with the visitor's address. Set it only after proving that visitors cannot fake it |

## Safety

- No real candidate or client data in this repository.
- No API keys in this repository. Keys are held by Sprites connectors.
- The server stores no ads and logs only status codes and times. The daily count is the only file it writes.
- With the real AI on, ads go to OpenRouter and to Anthropic. The page says so and asks visitors not to paste personal data.
