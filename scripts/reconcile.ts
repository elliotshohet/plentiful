import { merchantData } from "../lib/commerce";
import { pool } from "../lib/db";
try {
  const data = await merchantData();
  console.log(
    JSON.stringify(
      {
        invalidPayments: data.reconciliation,
        negativeBalances: data.negativeBalances,
      },
      null,
      2,
    ),
  );
  if (data.reconciliation.length || data.negativeBalances.length)
    process.exitCode = 1;
} finally {
  await pool.end();
}
