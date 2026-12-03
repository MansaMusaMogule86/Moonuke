-- On its own: a new enum value can't be used in the transaction that adds it.
alter type app.report_target add value if not exists 'comment';
