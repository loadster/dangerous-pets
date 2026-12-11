# Example Scripts

Scripts for testing Dangerous Pets with Loadster, and with the tools Loadster can import from. They all point at
https://dangerouspetstore.dev, so change the base URL if you're running your own store.

| File | What it shows |
|------|---------------|
| [playwright/adopt-a-pet.spec.ts](playwright/adopt-a-pet.spec.ts) | A Playwright Test spec for Loadster, using `@loadster/bot` for dataset credentials and bot numbers, test ids, a select, and an iframe |
| [loadster/black-market.js](loadster/black-market.js) | A Loadster code block that signs requests with HMAC-SHA256 using `crypto.hmacsha256hex` |
| [k6/shop.js](k6/shop.js) | A k6 script to try Loadster's k6 importer |
| [jmeter/dangerous-pets.jmx](jmeter/dangerous-pets.jmx) | A JMeter test plan to try the JMeter importer, with a CSV Data Set, a JSON Extractor, a Regular Expression Extractor, and assertions |
| [locust/locustfile.py](locust/locustfile.py) | A Locust locustfile to try the Locust importer |
| [ci/github-actions.yml](ci/github-actions.yml) | A GitHub Actions workflow that runs a Loadster scenario with the Loadster CLI and fails on slow responses or errors |

To play the Playwright spec or the code block from your own machine with the [Loadster CLI](https://loadster.com/manual/loadster-cli/):

```
$ loadster play -f ./examples/playwright/adopt-a-pet.spec.ts -t playwright
$ loadster play -f ./examples/loadster/black-market.js
```

To import the k6, JMeter, or Locust scripts, open your project's **Scripts** tab, choose **Create Script → Import
Script**, and pick the file. The JMeter plan reads `bot-accounts.csv`: the importer makes an empty dataset for it,
so upload the rows from [jmeter/bot-accounts.csv](jmeter/bot-accounts.csv) or from
https://dangerouspetstore.dev/datasets/bot-accounts.csv.
