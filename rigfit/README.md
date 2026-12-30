# RigFit

A website for planning a custom PC. Pick parts on a drawing that is to scale, see at once
whether they fit together, compare prices across stores, and save a quotation as a PDF.

## Run it

**Windows:** unzip the folder and double-click `RigFit.bat`. The first time it downloads Node.js (only if this
computer does not have version 22.13 or newer) and the packages into this folder, then starts the site and opens
your browser. Later it starts straight away. Nothing is installed on the computer itself.

**Mac or Linux:** install Node.js 22.13 or newer from https://nodejs.org, then run `./start.sh`.

**In Antigravity:** File > Open Folder, choose this folder, then Terminal > New Terminal and run `.\RigFit.bat`.

The address is http://localhost:3000. If that port is busy, the next free one is used and shown in the window.

The database file is created on the first run.

## What it is made of

| Layer | Technology | Files |
|---|---|---|
| Front end | HTML, CSS, JavaScript (no framework) | `public/` |
| Database page | HTML, CSS, JavaScript; read-only API | `public/database.html`, `public/js/database.js`, `src/dbview.js` |
| Back end | Node.js with Express | `server.js`, `src/app.js` |
| Database | SQLite | `src/schema.sql`, `src/db.js`, file `data/rigfit.db` |
| Live prices | Reads store websites | `src/pricing.js` |
| Compatibility rules | Shared by browser and server | `public/js/compat.js` |
| Tests | Node's built-in test runner | `test/` |

## How it works

1. **Build.** `build.js` loads parts from `/api/parts` and `bench.js` draws them as SVG, where 1 unit = 1 mm.
2. **Check.** `compat.js` tests socket, memory type and slots, card length, cooler height, radiator
   space, board size, power, connectors and drive slots. The server runs the same rules again
   before it accepts a quotation.
3. **Save.** Every change is saved to the `builds` and `build_items` tables, and described in `activity`.
   The build a browser has open and its country are kept in `clients`, so nothing is stored in the browser
   except the anonymous cookie that says which browser is which.
4. **Prices.** The server searches each store, keeps only titles that match the exact model, and saves the
   result in `offers`. A price is fetched again after 15 minutes.
5. **Quotation.** Prices are copied into `quotation_items`, so an old quotation never changes.

## Database tables

`markets`, `stores`, `parts`, `offers`, `store_checks`, `builds`, `build_items`, `quotations`, `quotation_items`,
`clients` (each browser and the build it has open), `activity` (every change, newest first)

### The Database page

Open **Database** in the menu (http://localhost:3000/database.html) to see everything that is stored:

- **Tables**: every table with its columns, row count and rows. Search, sort, page through, click a row to see
  all of it, follow a link to the row it points to, or download the table as CSV. Rows added since you opened
  the page are marked green; changed rows flash.
- **Activity**: a timeline of every build, edit, quotation and price, read from the `activity` table.
- **Structure**: the tables drawn as boxes, with lines for the links between them.
- **SQL query**: type a SELECT and see the answer. It reads through a read-only connection, so nothing can be
  changed or deleted from here.

The page checks for changes every 2 seconds, so new data appears without reloading. Turn this off with the
**Live** switch at the top. The server only answers this computer (127.0.0.1), so only you can see this page.

You can also print a summary in the terminal:

    npm run show-db

On Windows you can double-click `ShowDatabase.bat` instead.

You can also open `data/rigfit.db` with any SQLite viewer.

## About the prices

- A price with a store name was read from that store's website, with the time it was read.
- `data/store-snapshot.json` holds real prices read from the stores on 22 December 2026, so the site is useful
  before its first check. The page always shows how old a price is.
- A price marked **estimate** is a rough figure typed into `src/catalog.js`. It is used only until a store price is found.
- Some stores block automatic checks. For those, click **Search** to open the store, then **Type price** to
  save what you see. Run `npm run check-stores` to see which stores answer from your computer.
- When tested on 22 December 2026, these stores answered. Pakistan: TechMatched, Zestro Gaming and EezePC.
  India: PC Studio, Vedant Computers, EliteHubs and sometimes PrimeABGB and MD Computers.
  Zah Computers and Junaid Tech refused. PakByte asks programs not to use its search, so it is set to manual.
- "Tray" processors are sold without a box or a cooler, which is how most Pakistani shops sell them. They are
  separate entries, so the compatibility check asks for a cooler.
  After a refusal the app waits 5 minutes before asking about that part again.
- Part sizes come from published specifications. Check the maker's page before you order.

## Other commands

    npm test              run the tests
    npm run check-stores  test the connection to every store
