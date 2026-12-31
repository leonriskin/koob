# Working together on Koob

1. The repository owner invites the other developer through GitHub Settings → Collaborators → Add people. The collaborator accepts the invitation from GitHub.
2. Clone the repo and run `npm run dev`. Check `npm test` and `npm run build` before making changes.
3. Start from the latest stable branch:

```bash
git switch main
git pull --ff-only
git switch -c feature/describe-change
```

4. Make a small focused change, document decisions, and test it. Commit and push the branch, then open a pull request against main.

```bash
npm test
npm run build
git add .
git commit -m "Describe the improvement"
git push -u origin feature/describe-change
```

5. Review each other's pull requests and only merge after tests and a playable review. Avoid simultaneous large edits to the same module where possible. Do not rewrite or force-push main.
6. Track playtest feedback in GitHub Issues, with repro steps, viewport, actual result, expected result, and screenshot if useful. Never commit credentials or user-private data.

Suggested ownership split: one developer tunes the pure rules in game.js and tests; the other improves the cube's materials, motion and game feel in the CSS/UI/effects modules. Agree on gameplay API changes before merging cross-module work.
