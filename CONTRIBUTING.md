# Contributing

How SP-35 team members make changes to this repository. Setup instructions are in the [README](README.md).

## Workflow

1. **Start from an up-to-date `main`:**

   ```bash
   git checkout main
   git pull origin main
   ```

2. **Create a branch for each change.** Never commit directly to `main`.

   ```bash
   git checkout -b feature/short-description   # new feature
   git checkout -b fix/short-description       # bug fix
   git checkout -b docs/short-description      # documentation only
   ```

3. **Make your change and test it** (see [Before opening a pull request](#before-opening-a-pull-request)).

4. **Commit in small, focused steps.** Review what you are about to commit first:

   ```bash
   git status
   git diff
   git add <files>
   git commit -m "Add expiration filter to pantry screen"
   ```

   Write the message as a short imperative summary of what the commit does. Avoid `git add .` until you have checked `git status` for files that should not be committed.

5. **Push your branch:**

   ```bash
   git push -u origin feature/short-description
   ```

6. **Open a pull request** on GitHub from your branch into `main` (or run `gh pr create` if you use the GitHub CLI). Describe what changed and how you tested it.

7. **Ask a teammate to review.** Address comments by pushing more commits to the same branch. Merge only after approval, then delete the branch.

If `main` moved while you were working, update your branch with `git pull origin main` and fix any conflicts before merging.

## Before opening a pull request

```bash
cd backend
npm test             # needs MySQL running and migrations applied

cd ../smart-pantry
npm test
npm run lint
```

## Rules

- **Never commit secrets.** `.env` files are ignored by Git; only update the `.env.example` files, using placeholders. API keys and database credentials belong only in `backend/.env`, never in the app or in `EXPO_PUBLIC_` variables. If a secret is committed by mistake, tell the team immediately so it can be rotated. Deleting it in a later commit does not remove it from history.
- **No real user data** in commits: no database dumps, exports or screenshots with personal information.
- **Database changes:** add a new numbered file in `backend/db/migrations/` (e.g. `004_add_something.sql`). Never edit a migration that teammates have already applied.
- **Expo packages:** install with `npx expo install <package>` so versions stay compatible with SDK 54. Use `npm install` for backend packages.
- **Commit `package-lock.json`** whenever dependencies change, so everyone installs the same versions.
- **Keep the structure:** new endpoints follow the `routes → controllers → services` pattern. Every query on user data must be filtered by `req.user.id`.
- **Project documents** (PDFs, `index.html`, team photos) at the repository root are shared group files. Coordinate with the team before changing them.
- Keep pull requests small and focused.
