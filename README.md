# María writes on WhatsApp at 9:14 pm. Who calls her?

<a href="https://pedroaulestia.github.io/speed-to-lead/"><img src="docs/demo.webp" width="100%" alt="The demo. It's 9:14 pm and the office is dark. María tells the bot her name, that she wants solar panels and that she lives in Quito. Ana gets her. The night goes by, the sun comes up and the blinds open. Ana doesn't call in thirty minutes, so María moves to Luis, and Luis calls her."></a>

**[Be María for a minute →](https://pedroaulestia.github.io/speed-to-lead/)** The page runs in English and Spanish, and it uses the same rules as the bot.

This is a small WhatsApp bot for companies that call their customers back. It asks three questions and gives the customer to one person on the team. If that person doesn't call in time, someone else gets the customer.

## What it decides

- **Who gets María.** Someone who covers her city, taking turns. If nobody covers it, the manager gets her.
- **What María hears.** At night the bot doesn't promise a call in five minutes. It says: "We open tomorrow at 9:00 am, and Ana will call you before 9:30 am."
- **When Ana is late.** Each person has 30 minutes of office time. Nights and weekends don't count.
- **What happens then.** María moves to Luis, and Ana gets a message about it, so the two of them don't call the same person.
- **How the team answers.** Ana writes "done" on WhatsApp after she calls. She doesn't have to open another app.

All of these numbers, cities and people are in one file, [team.js](team.js).

## How it's built

| | |
|---|---|
| [src/rules.js](src/rules.js) | Every decision. It takes what just happened and returns what has to happen next. It never reads a clock or sends a message, so a test can go through a whole week without waiting. |
| [src/hours.js](src/hours.js) | Office hours in any time zone, including the nights when the clocks change. |
| [src/messages.js](src/messages.js) | Every sentence the bot can say, in English and Spanish. |
| [server/](server) | The connection with WhatsApp. It checks that each request really comes from Meta, ignores repeated messages and tries again when WhatsApp is busy. |
| [demo/](demo) | The page above. |

The server saves each event as one line in a file. When it restarts, it reads those lines through the same rules and ends up where it was. There's no database and there's nothing to install apart from Node.

## Run it

```
git clone https://github.com/pedroaulestia/speed-to-lead
cd speed-to-lead
npm test
```

To connect it to a real number:

1. Create an app with WhatsApp in [Meta for Developers](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started).
2. Copy `.env.example` as `.env` and fill it in.
3. Write your team, your hours and your cities in `team.js`.
4. Run `npm start` on a server with an https address, and give Meta that address followed by `/webhook`.

WhatsApp only delivers free text to people who wrote to you in [the last 24 hours](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages). For the messages to your team you'll need an approved template, and its name goes in `TEAM_TEMPLATE`.

## Before you use it

The 38 tests run against a pretend WhatsApp that behaves the way Meta's documentation says. I haven't connected this version to a real number yet. It's meant for a team of a few people with one server.

María, Ana, Luis, Sofía, Marta and the solar panel company are invented. The idea comes from a product I built to connect patients with doctors, and the code here is new.

[MIT license](LICENSE) · Made by [Pedro Aulestia](https://pedro-aulestia.web.app)
