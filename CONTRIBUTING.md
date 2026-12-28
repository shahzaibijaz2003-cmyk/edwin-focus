# Contributing to EDWIN Focus

Small fixes are welcome, including clearer Roman Urdu labels, keyboard navigation improvements and tests for a planner edge case. For a larger change, describe the user problem in an issue first. Use fictional examples. For sensitive issues, follow [the security guide](SECURITY.md).

## Make a change

Use Node.js 24 from the repository root. No package installation is needed.

1. Edit the source in `src/`. Add a regression test in `test/` for a behavior fix.
2. Rebuild the portable file and run the checks.

   ```sh
   node scripts/build.js
   node --test test/*.test.js
   node scripts/build.js --check
   ```

3. Open `dist/EDWIN-Focus.html` offline and run the relevant [manual checks](docs/TESTING.md). Check changed text in English and Roman Urdu.
4. Commit both generated HTML files, `dist/EDWIN-Focus.html` and `docs/index.html`, with any source change that affects them. Describe what you tried in the pull request.

Keep the app usable as one local file. Avoid remote resources, accounts, telemetry, browser permission requests and new dependencies. Treat imported text as untrusted. If you change how data is saved, test an older backup and explain how existing users can keep their work.

## Maintainer checklist

- Reproduce the issue with sample data and check the new behavior against it.
- Review changes to storage, imports and exports. Verify that cancelling a restore leaves existing work intact.
- Run the checks above on the proposed revision. Review the source diff and confirm the generated file matches it.
- Before a release, check the version, record the browser checks you ran and test the exact HTML file intended for distribution.
