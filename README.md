# page-reader

Opens URLs in a real, headed Chromium inside Docker and saves what a visitor would see.
The only requirement is a running Docker. The image is built automatically on the first run.

## Usage

```bash
# Read one or more pages
./read.sh https://example.com https://example.org

# Read a page and follow up to 10 of its links (the default)
./read.sh https://example.com --depth 1

# Follow up to 30 links, only those that look like products
./read.sh 'https://www.amazon.com.mx/s?k=ssd+nvme' --depth 1 --max-links 30 --match '/dp/'
```

Quote URLs that contain `?` or `&`, otherwise the shell interprets those characters.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `--depth <n>` | `0` | Levels of links to follow. `0` reads only the given URLs. |
| `--max-links <n>` | `10` | Maximum links followed per page. Has no effect with `--depth 0`. |
| `--match <regex>` | none | Only follow links whose URL or text matches. Case-insensitive. |
| `--all-sites` | off | Also follow links to other sites. |
| `--help` | | Show the built-in help. |

### How many pages will it read?

- There is no limit on the URLs you pass, and no upper bound for `--max-links`.
- `--max-links` applies to each page, not to the whole run. One URL with `--max-links 10` reads up to
  11 pages at `--depth 1` (1 + 10) and up to 111 at `--depth 2` (1 + 10 + 100).
- Pages are read one at a time, with a pause of 1 to 2.5 seconds between them. Large runs take longer
  and are more likely to be blocked, so combine a high `--max-links` with `--match`.

## Output

Each run creates `output/<timestamp>/` with:

- one `.md` per page: text, structured data and links
- one `.png` per page: the visible area
- `index.json`: every page visited, with its status, source page and any error

## Use it from Claude

Claude Code can run `read.sh` and then read the files it creates.

### From this folder

Clone the repository, open Claude Code in it and ask in plain language:

```bash
git clone git@github.com:juliorr/page-reader.git
cd page-reader
claude
```

Example prompts:

```text
Use ./read.sh to read https://example.com and summarize it.

Use ./read.sh to read these two product pages and compare price, specs and seller: <url 1> <url 2>

Use ./read.sh on this search page, follow up to 20 product links and list the 5 cheapest: <url>
```

### From any project, with the `/page-reader` skill

Install the skill once per computer, from your clone:

```bash
./install-skill.sh
```

This writes `~/.claude/skills/page-reader/SKILL.md` with the location of the clone. Then, in any project:

```text
/page-reader https://example.com
/page-reader <url 1> <url 2> compare price, specs and seller
/page-reader <search url> follow up to 20 products and list the 5 cheapest
```

- The skill runs only when you type `/page-reader`. Claude never starts it on its own.
- Run `./install-skill.sh` again after moving the clone or updating `skill/SKILL.md`. It replaces the
  installed copy, so make your changes in `skill/SKILL.md`.
- If the command does not appear, restart Claude Code.
- To uninstall, delete `~/.claude/skills/page-reader`.

### From the Claude web or desktop chat

A regular chat cannot run the script on your computer. Run it yourself and attach the `.md` and `.png`
files from `output/<timestamp>/` to the conversation.

## Notes

- Cookies persist in the `page-reader-profile` volume. Reset: `docker volume rm page-reader-profile`.
- Locale and time zone default to Mexico. Override with `READER_LOCALE` and `READER_TIMEZONE`:
  `READER_LOCALE=en-US READER_TIMEZONE=America/New_York ./read.sh https://example.com`
- CAPTCHAs and blocks are reported as `BLOCKED?`, not bypassed. Links on those pages are not followed.
- Only one instance runs at a time, because the browser profile is shared.
- Tests: `npm test` (no browser needed).
