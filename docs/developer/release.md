# Release checklist

Accrual is at version 0.1.0 and has not been released. This checklist is for the
maintainer cutting a release. It follows [Semantic Versioning](https://semver.org); while
the major version is 0, flags, formats and functions can change in any release, and the
changelog says so.

## Before tagging

1. **Decide the version.** Edit `version` in `package.json`; `accrual --version` reads it.
   Keep `package-lock.json` in step (`npm install --package-lock-only`).
2. **Changelog.** In `CHANGELOG.md` and `docs/project/changelog.md`, rename `Unreleased`
   to the version and date, and list Added, Changed, Fixed and Removed items from the
   merged pull requests. Start a new empty `Unreleased`.
3. **Full check on a clean clone.**

   ```sh
   git clone https://github.com/dontriimmaz/accrual && cd accrual
   npm ci
   npm run check
   npm run demo
   bash scripts/create-issues.sh --dry-run
   ```

4. **Live check on testnet** (not in CI): `npm run testnet`, and a bounded contract-account
   sync as in [the RPC guide](../guides/contract-account-rpc.md). Record the date and what
   ran in [Limitations](../project/limitations.md) and the README.
5. **Package contents.** `npm pack --dry-run` should list `dist/`, `examples/`,
   `CHANGELOG.md`, `README.md`, `LICENSE` and `package.json` only (40 files for 0.1.0). Then pack
   it, install the tarball in an empty ES-module project, run `accrual --version`, and run
   the library snippet from [Using the library](../guides/integrators.md).
6. **Docs.**
   - README status and compatibility match the new version.
   - [Compatibility](../project/compatibility.md) matches `package.json` (Node.js range and
     every pinned dependency).
   - Every command in the docs still works; every flag or key change is in the reference.
   - Run a link check over `docs/` (every relative link and every `SUMMARY.md` entry).
7. **Security review.** No secrets in the tree or history; dependencies pinned and audited
   (`npm audit`); [Security](../project/security.md) is current.
8. **Wave issues.** Closed tasks are removed from `docs/wave-issues.md` (keep the layout
   described at its top intact), and new tasks follow the format.

## Tag and publish

1. Merge the release pull request to `main` and wait for CI to pass.
2. Tag: `git tag v<version>` on that commit and push the tag.
3. Create a GitHub release from the tag, with the changelog section as the notes.
4. Publish to npm only when the maintainer decides to: `package.json` has `files` and
   `bin` set and no `prepare` script, so run `npm run build` first. After publishing,
   update the install instructions in the README, Quick start and library guide from
   "clone and build" to `npm install accrual`.

## After release

- Check that the README badge and the release page are correct.
- Open a new `Unreleased` section in both changelogs.
- Re-verify the docs site renders from `docs/SUMMARY.md`.
