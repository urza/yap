# First-Run Setup

Status: DONE (2026-11-29)

Do the tasks below one time in each new sandbox. Do them in order. When all tasks are complete:

1. Write a short result under each task, in its **Result** line.
2. Change the status line above to `Status: DONE (YYYY-MM-DD)`. Use today's date.

If a task fails, do not mark the file as done. Write the error in the task's **Result** line and tell the user.

---

## Task 1 - Memories

Check if ".claude-memory" folder exists in this project. If not, create it. Your memories will be stored there. We may or may not add that to .gitignore depending on public/private status of this repository on GitHub. Ask user about it if you just created.

**Result:** This sandbox had no `.claude-memory/` folder (it is gitignored,
so a fresh checkout does not carry it over). Created an empty
`.claude-memory/` folder. `.gitignore` already excludes it
(`.claude-memory/*`), so no question for the user was needed.
Re-run 2026-11-29: the folder was present with its memories. No change.

## Task 2 - Prompt spellcheck

**Goal:** Claude Code underlines misspelled words in the prompt input.

1. Install the spell checker and the English dictionary:

   ```bash
   sudo apt-get install -y aspell aspell-en
   ```

2. Add this block to `~/.claude/settings.json`:

   ```json
   {
     "spellcheck": {
       "enabled": true
     }
   }
   ```

   **Caution:** This must go in the **user** settings file (`~/.claude/settings.json`). Claude Code ignores a `spellcheck` block in project or local settings. If the file already exists, merge the block into it. Do not overwrite the other keys. A safe merge command:

   ```bash
   mkdir -p ~/.claude
   [ -f ~/.claude/settings.json ] || echo '{}' > ~/.claude/settings.json
   jq '.spellcheck = {"enabled": true}' ~/.claude/settings.json > ~/.claude/settings.json.tmp \
     && mv ~/.claude/settings.json.tmp ~/.claude/settings.json
   ```

3. Set case-insensitive checking.

   Without this, lowercase `english` is flagged because the dictionary only
   has `English`. The fix is one line in `~/.aspell.conf`:

   ```
   ignore-case true
   ```

   This personal config applies to every aspell run by this user, including
   the Claude Code spellcheck process. With it, one lowercase entry in the
   personal dictionary also covers all case forms.

4. Verify:

   ```bash
   command -v aspell                        # must show a path
   jq .spellcheck ~/.claude/settings.json   # must show {"enabled": true}
   ```

   aspell can do only one language per run. The guide to merge two
   dictionaries by hand is in `aspell-spellcheck.md`. The underline shows
   after the next session restart.

**Result:** Fresh sandbox, aspell was not installed. Installed aspell,
aspell-en and aspell-cs. Added
`"spellcheck": {"enabled": true, "language": "cs"}` to `~/.claude/settings.json`.
Wrote `ignore-case true` to `~/.aspell.conf`. Also re-applied the Czech+English
dictionary merge from `aspell-spellcheck.md`, because one aspell run reads one
language only. Test `printf 'ahoj česky hello english qqqzz' | aspell list --lang=cs`
prints only `qqqzz`. The underline appears after a session restart.
Re-run 2026-11-29 (new sandbox): the same steps again. The test prints only `qqqzz`.

## Task 3 - Status line

Install the Claude Code CLI status line customization from `statusline.sh`. Read that file, the instructions are inside.

**Result:** Added `"statusLine": {"type": "command", "command": "bash
/d/PROJECTS/Yap/statusline.sh"}` to `~/.claude/settings.json` (the repo lives
at `/d/PROJECTS/Yap`; an older sandbox had it at `Yap-r2`). jq is present.
A test with a sample stdin snapshot renders
`Yap > Sonnet 5 (max) > 72% cntx` with the context part in yellow.
Re-run 2026-11-29: the same setting again. The test renders
`Yap > main > Opus 5.5 (max) > 72% cntx`, with the context part in yellow.

---

<!-- Add more tasks above this line. Keep the same structure: Goal, steps, verify, Result. -->
