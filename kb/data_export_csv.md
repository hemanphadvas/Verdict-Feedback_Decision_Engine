# CSV / Data Export Limits (synthetic KB article)

CSV exports from any report screen are capped at 50,000 rows per export.
For larger datasets:

- Split the export using the date-range filter and run it in batches.
- Use the `/v1/reports/export` API endpoint, which streams results and has
  no row cap, instead of the UI export button.
- Scheduled exports (Settings > Exports > Scheduled) can run nightly and
  write directly to an S3 bucket or SFTP destination, bypassing the UI cap
  entirely.

The 50,000-row UI cap exists to keep the browser from timing out on large
exports; it is not a data-access restriction.
