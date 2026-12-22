# Hypersona status

[status.hypersona.org](https://status.hypersona.org) says whether Hypersona works right now. The checks run on GitHub, outside Hypersona's own hosting, so the page keeps telling the truth when Hypersona is down.

[Upptime](https://upptime.js.org) does the checking. The page is ours.

## How it works

| File                                       | What it does                                                                                                                                                                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`.upptimerc.yml`](.upptimerc.yml)         | The addresses that are checked, and when an answer counts as slow (over 5 seconds, three times in a row).                                                                                                                                                   |
| [`check.yml`](.github/workflows/check.yml) | Runs the checks, then asks `wait.yml` for the next one. Its schedule only starts the checks again after they stopped, because GitHub starts scheduled runs hours late. The page shows when the last check ran, and says so when that is over two hours ago. |
| [`wait.yml`](.github/workflows/wait.yml)   | Waits four minutes and starts the next check, so there is one about every five minutes. The wait is the wait timer of the environment `between-checks` (Settings, Environments), and uses no machine.                                                       |
| [`daily.yml`](.github/workflows/daily.yml) | Writes every answer down once a day. This also keeps the schedules alive: GitHub stops them after 60 quiet days.                                                                                                                                            |
| `history/`                                 | What the checks found. Written by the checks, never by hand.                                                                                                                                                                                                |
| [`page/`](page/)                           | The page: plain files, no build and no dependencies. It loads `history/`, the incidents and the time of the last check from GitHub in the visitor's browser.                                                                                                |
| [`page.yml`](.github/workflows/page.yml)   | Tests the page and publishes it to GitHub Pages.                                                                                                                                                                                                            |

"Your data and your apps" checks that the service runs and reaches its database. It does not sign in, read or save anything.

The workflows use the token GitHub makes for each run and throws away after it. There is no personal access token, and Upptime's own workflows, which need one, are not used. An update of Upptime comes as a Dependabot pull request.

## When something is wrong

A check that fails opens an issue with the label `status`, and closes it when the part works again. The page shows it as an incident.

- **Tell people more**: write a comment on the issue. It shows under "What we know" as plain text, with the time. The page leaves out what was written before the issue was locked, because until then anyone can comment. Upptime locks its own issues at once.
- **Report what the checks do not see**: open an issue with the labels `status` and the part's `slug` from `.upptimerc.yml`, then lock it. Put the word "slow" in the title when the part is slow and not down. Write your notes after you lock it. Close the issue when it is over.
- **Get an email**: choose Watch, Custom, Issues on this repository.

This repository is public. Never write an internal address, a name or anything about a person in an issue.

## Work on the page

```bash
npm test                          # Node 24, no install
python3 -m http.server -d page    # then open http://localhost:8000
```

The design is that of hypersona.org.

## Licence

Apache-2.0, see [LICENSE](LICENSE). Upptime is [MIT](https://github.com/upptime/uptime-monitor/blob/master/LICENSE). The fonts Chivo and IBM Plex Sans have the [SIL Open Font License](https://openfontlicense.org).
