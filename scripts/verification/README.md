# Inventory verification

Uses the local Spring backend and its configured Supabase database. There are no mocked API responses. Test-created farms, accounts and inventory rows are removed in `finally`; database unit tests use transaction rollback.

Start the frontend verification server from Eggprompt-FE:

```sh
npm run dev -- --config scripts/verification/vite.config.mjs
```

From Eggprompt-BE, run database and concurrency tests:

```sh
EGGPROMPT_DATABASE_TEST=true ./mvnw -Dtest=InventoryDatabaseTests,InventoryConcurrencyTests test
```

To run the browser check too, provide a Node-resolvable Playwright installation (or its absolute module path). An installed Google Chrome is used:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright EGGPROMPT_BROWSER_TEST=true ./mvnw -Dtest=InventoryBrowserTests test
```

The browser test starts Spring on port 8094, generates a temporary account session internally and verifies supplier/item persistence, independent lots, insufficient stock rejection, stock movements, supplier receipt history and mobile layout. It does not send mail. Screenshots and the browser result are saved under `/tmp`.

Only the backend accesses the new tables. RLS is enabled and the Supabase browser roles have no direct table privileges. Apply `db/migrations/20261223_inventory_suppliers.sql` on another environment before running the backend there; it has already been applied to EggPrompt-DB. The migration adds tables and does not seed business records. Purchase orders, automatic finance posting and automatic feed/treatment stock deductions are separate features.
