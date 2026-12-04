# Source provenance

Recovered production version: 20
Original source commit: `fac54f69bdba8d2489fc661406f1d7f34c05d26a`
Original source tree: `7dbfbc47c235fa1deefc51e9168455d90035b1d7`
Source archive: `Matrix_Events_V20_Exact_Source.zip`
Archive SHA-256: `61cdf98546618c94c2c3f1a474c66ea64b49ea7d73599609e43508a14619ca97`
Preparation date: 2 December 2026

The archive was verified before extraction. This import uses no files from the older Version 12 checkout.

## Intentional differences

- Omitted all 42 tracked generated/stale `dist/` files. Rebuild from `web/` when authorized.
- Omitted five internal Markdown documents and the private review transcript.
- Replaced the old `.gitignore` with exclusions for generated output, local records, credentials and private materials.
- Redacted a restricted client name in `web/events.json`, `web/what-we-create.html` and `web/work.html`. The replacement is “International partner meets”. Existing destinations are retained.
- Added README, this provenance record and a hash manifest. Application source is otherwise unchanged.

`source-manifest.csv` maps every retained original file to its archive and import SHA-256 hashes. The sanitized import must not be described as byte-identical to the complete production commit.

## History policy

Start a fresh GitHub history from this sanitized snapshot. Do not push the original Git history: deleting private documents only at HEAD would leave their earlier versions accessible in Git history. Original source and history are preserved separately in the recovery archive/repository. This record preserves attribution and traceability without copying private history.
