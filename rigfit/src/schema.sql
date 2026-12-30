-- RigFit database (SQLite). The file is created at data/rigfit.db on first run.

CREATE TABLE IF NOT EXISTS markets (
  code        TEXT PRIMARY KEY,          -- IN, PK
  name        TEXT NOT NULL,
  currency    TEXT NOT NULL,             -- INR, PKR
  locale      TEXT NOT NULL,
  per_inr     REAL NOT NULL,             -- exchange rate used to convert estimates
  rate_at     TEXT                       -- when the exchange rate was last downloaded
);

CREATE TABLE IF NOT EXISTS stores (
  id          TEXT PRIMARY KEY,
  market      TEXT NOT NULL REFERENCES markets(code),
  name        TEXT NOT NULL,
  base_url    TEXT NOT NULL,
  search_url  TEXT NOT NULL,             -- {q} is replaced by the search words
  adapter     TEXT NOT NULL DEFAULT 'auto' -- auto, woo, shopify, html, or manual (how to read prices)
);

CREATE TABLE IF NOT EXISTS parts (
  id           TEXT PRIMARY KEY,
  category     TEXT NOT NULL,            -- cpu, board, cooler, ram, gpu, storage, psu, case
  brand        TEXT NOT NULL,
  name         TEXT NOT NULL,
  specs        TEXT NOT NULL,            -- JSON: socket, length, watts ...
  search_text  TEXT NOT NULL,            -- what to type into a store's search box
  phrase       TEXT,                     -- shorter words, for stores whose search needs an exact phrase
  match_all    TEXT NOT NULL,            -- JSON: words a store title must contain
  match_none   TEXT NOT NULL,            -- JSON: words it must not contain
  estimate_inr INTEGER NOT NULL          -- rough price, used only until a store price is found
);

-- Latest price of a part at a store
CREATE TABLE IF NOT EXISTS offers (
  part_id     TEXT NOT NULL REFERENCES parts(id),
  store_id    TEXT NOT NULL REFERENCES stores(id),
  title       TEXT NOT NULL,             -- product title exactly as the store shows it
  price       INTEGER NOT NULL,
  url         TEXT NOT NULL,
  in_stock    INTEGER NOT NULL,
  fetched_at  TEXT NOT NULL,
  typed       INTEGER NOT NULL DEFAULT 0, -- 1 = a person read it on the store page and typed it in
  PRIMARY KEY (part_id, store_id)
);

-- Result of the last look-up, including "not listed" and errors
CREATE TABLE IF NOT EXISTS store_checks (
  part_id     TEXT NOT NULL REFERENCES parts(id),
  store_id    TEXT NOT NULL REFERENCES stores(id),
  status      TEXT NOT NULL,             -- found, not_listed, error
  message     TEXT,
  checked_at  TEXT NOT NULL,
  PRIMARY KEY (part_id, store_id)
);

CREATE TABLE IF NOT EXISTS builds (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT NOT NULL UNIQUE,
  client_id   TEXT NOT NULL,             -- anonymous browser id from a cookie
  name        TEXT NOT NULL,
  market      TEXT NOT NULL REFERENCES markets(code),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS build_items (
  build_id    INTEGER NOT NULL REFERENCES builds(id) ON DELETE CASCADE,
  slot        TEXT NOT NULL,             -- cpu, board, ... storage, storage2
  part_id     TEXT NOT NULL REFERENCES parts(id),
  qty         INTEGER NOT NULL DEFAULT 1,
  store_id    TEXT REFERENCES stores(id), -- store the user picked; NULL = cheapest
  PRIMARY KEY (build_id, slot)
);

CREATE TABLE IF NOT EXISTS quotations (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_no       TEXT NOT NULL UNIQUE,
  client_id      TEXT NOT NULL,
  build_code     TEXT NOT NULL,
  build_name     TEXT NOT NULL,
  market         TEXT NOT NULL,
  customer_name  TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  parts_total    INTEGER NOT NULL,
  service_charge INTEGER NOT NULL DEFAULT 0,
  grand_total    INTEGER NOT NULL,
  power_draw     INTEGER NOT NULL,
  warnings       TEXT NOT NULL,          -- JSON list of compatibility notes
  created_at     TEXT NOT NULL,
  valid_until    TEXT NOT NULL
);

-- Prices are copied here so an old quotation never changes
CREATE TABLE IF NOT EXISTS quotation_items (
  quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  slot         TEXT NOT NULL,
  part_name    TEXT NOT NULL,
  qty          INTEGER NOT NULL,
  unit_price   INTEGER NOT NULL,
  store_name   TEXT,                     -- NULL when the price is only an estimate
  url          TEXT,
  priced_at    TEXT,
  PRIMARY KEY (quotation_id, slot)
);

-- One row per browser (anonymous cookie id). Holds what the browser used to keep in localStorage.
CREATE TABLE IF NOT EXISTS clients (
  id            TEXT PRIMARY KEY,
  market        TEXT REFERENCES markets(code),
  current_build TEXT REFERENCES builds(code) ON DELETE SET NULL, -- build open on the Build page
  first_seen    TEXT NOT NULL,
  last_seen     TEXT NOT NULL
);

-- Every change people make, newest last. Shown on the Database page.
CREATE TABLE IF NOT EXISTS activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL,
  client_id  TEXT,
  kind       TEXT NOT NULL,              -- build.created, build.updated, build.deleted, quote.created, price.typed, price.checked, rates.updated
  ref        TEXT,                       -- build code, quotation number or part id
  summary    TEXT NOT NULL,
  data       TEXT                        -- JSON with the details behind the summary
);
