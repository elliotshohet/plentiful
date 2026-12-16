import { pool } from "../lib/db";
import { transaction, adminData } from "../lib/commerce";
import { report } from "../lib/reporting";
if (
  !new URL(process.env.DATABASE_URL!).pathname.includes("plentiful_benchmark_")
)
  throw new Error("Benchmark requires its isolated database wrapper.");
try {
  await transaction(async (c) => {
    await c.query(
      "INSERT INTO customers(id,name,email) SELECT 'bench-c-'||n,'Customer '||n,'bench-'||n||'@example.test' FROM generate_series(1,1000) n",
    );
    await c.query(
      "INSERT INTO merchants(id,name,category) SELECT 'bench-m-'||n,'Merchant '||n,'Demo' FROM generate_series(1,100) n",
    );
    await c.query(
      "INSERT INTO bills(id,customer_id,merchant_id,total,status,item_name) SELECT 'bench-b-'||n,'bench-c-'||((n%1000)+1),'bench-m-'||((n%100)+1),1000,'paid','Demo service' FROM generate_series(1,10000) n",
    );
    await c.query(
      "INSERT INTO payments(id,bill_id,total,card,rewards,earned) SELECT 'bench-p-'||n,'bench-b-'||n,1000,1000,0,300 FROM generate_series(1,10000) n",
    );
    await c.query(
      "INSERT INTO reward_ledger(customer_id,payment_id,amount,kind) SELECT 'bench-c-'||((n%1000)+1),'bench-p-'||n,300,'earned' FROM generate_series(1,10000) n",
    );
  });
  await pool.query("ANALYZE");
  const cases: [string, () => Promise<unknown>][] = [
    [
      "customer history",
      () => report({ kind: "payments", customer: "bench-c-50" }),
    ],
    ["merchant bills", () => report({ kind: "bills", merchant: "bench-m-5" })],
    ["reference search", () => report({ kind: "payments", q: "bench-p-9000" })],
    ["admin overview", () => adminData(true)],
  ];
  const results = [];
  for (const [name, run] of cases) {
    const times = [];
    for (let n = 0; n < 5; n++) {
      const start = performance.now();
      await run();
      times.push(performance.now() - start);
    }
    results.push({
      name,
      maxMs: Math.round(Math.max(...times)),
      meanMs: Math.round(times.reduce((a, b) => a + b) / times.length),
    });
  }
  const plan = await pool.query(
    "EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM bills WHERE customer_id='bench-c-50' ORDER BY created_at DESC,id DESC LIMIT 25",
  );
  console.log(
    JSON.stringify(
      {
        fixture: { customers: 1000, merchants: 100, payments: 10000 },
        results,
        queryPlan: plan.rows[0]["QUERY PLAN"],
      },
      null,
      2,
    ),
  );
  if (results.some((r) => r.maxMs > 2000))
    throw new Error("A local query exceeded the 2s demonstration budget.");
} finally {
  await pool.end();
}
